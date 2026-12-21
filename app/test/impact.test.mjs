import { test } from 'node:test';
import assert from 'node:assert/strict';
import { classifyEdit, combineGuards } from '../src/lib/impact.js';

const sub = (a, b) => assert.equal(classifyEdit(a, b).mustBeSubstantive, true, `${a} → ${b} should be substantive`);
const eligible = (a, b) => {
  const r = classifyEdit(a, b);
  assert.equal(r.mustBeSubstantive, false, `${a} → ${b} should allow editorial: ${r.reasons}`);
  assert.deepEqual(r.allowedDecisions, ['editorial', 'substantive']);
  return r;
};

const R01 = 'Max Bolus default for the Adult profile is 10 U. The bolus calculator shall cap any recommendation at Max Bolus and show a warning when it does.';

const cases = [
  ['10 U → 15 U', () => sub(R01, R01.replace('10 U', '15 U'))],
  ['10 → 10.0 (conservative: treated as a change)', () => sub('limit is 10 U', 'limit is 10.0 U')],
  ['10.5 U → 105 U is never trivial', () => sub('cap 10.5 U', 'cap 105 U')],
  ['mg/dL → mmol/L', () => sub('target 100 mg/dL', 'target 100 mmol/L')],
  ['shall → should', () => sub('The app shall warn', 'The app should warn')],
  ['above → at or above', () => sub('warn above 250 mg/dL', 'warn at or above 250 mg/dL')],
  ['adding "not"', () => sub('The pump shall deliver', 'The pump shall not deliver')],
  ['within 3 minutes → within 5 minutes', () => sub('blocked within 3 minutes', 'blocked within 5 minutes')],
  ['adding "and"', () => sub('show IOB', 'show IOB and COB')],
  ['4x → 3x', () => sub('not exceed 4x the basal', 'not exceed 3x the basal')],
  ['percent change', () => sub('battery 15%', 'battery 20%')],
  ['less than → no more than', () => sub('less than 12 minutes', 'no more than 12 minutes')],
  ['must → may', () => sub('User must confirm', 'User may confirm')],
  ['adding "unless"', () => sub('Suspend delivery', 'Suspend delivery unless overridden')],
  ['adding "only"', () => sub('Allow remote bolus', 'Allow remote bolus only')],
  ['removing a number', () => sub('Show 3 decimals', 'Show decimals')],
  ['hours → days', () => sub('keep logs 30 hours', 'keep logs 30 days')],
  ['≤ → <', () => sub('IOB ≤ Max IOB', 'IOB < Max IOB')],
  ['adding "never"', () => sub('recommend a bolus above Max', 'never recommend a bolus above Max')],
  ['if → when', () => sub('alert if lost', 'alert when lost')],
  ['typo sreen → screen (eligible, not trivial)', () => {
    const r = eligible('App shall show active insulin (IOB) and carbs (COB) on the home sreen', 'App shall show active insulin (IOB) and carbs (COB) on the home screen');
    assert.equal(r.trivial, false);
  }],
  ['case-only change is trivial', () => assert.equal(eligible('The App Shall Warn', 'the app shall warn').trivial, true)],
  ['punctuation-only change is trivial', () => assert.equal(eligible('The app shall warn.', 'The app shall warn').trivial, true)],
  ['whitespace-only change is trivial', () => assert.equal(eligible('The  app shall\nwarn', 'The app shall warn').trivial, true)],
  ['user → clinician (eligible; semantic, left to the agent)', () => eligible('The user shall confirm', 'The clinician shall confirm')],
  ['adding the rounding clause (eligible; semantic)', () =>
    eligible('Temporary basal rate shall not exceed 4x the current scheduled basal', 'Temporary basal rate shall not exceed 4x the current scheduled basal, rounded down to pump increments')],
  ['identical text', () => assert.equal(eligible('same', 'same').trivial, true)],
];

for (const [name, fn] of cases) test(`guardrail: ${name}`, fn);

test('guardrail: reasons name the rule group', () => {
  const r = classifyEdit(R01, R01.replace('10 U', '15 U'));
  assert.match(r.reasons.join(' '), /Numbers and quantities/);
  assert.deepEqual(r.allowedDecisions, ['substantive']);
});

test('combineGuards: any substantive field makes the whole change substantive', () => {
  const g = combineGuards([
    { field: 'summary', before: 'home sreen', after: 'home screen' },
    { field: 'description', before: '10 U', after: '15 U' },
  ]);
  assert.equal(g.mustBeSubstantive, true);
  assert.deepEqual(g.allowedDecisions, ['substantive']);
  assert.match(g.reasons.join(' '), /description: Numbers/);
});

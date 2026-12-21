/**
 * Change-impact guardrail (pure, no AI, no Forge imports).
 *
 * classifyEdit(before, after) decides whether an edit to a requirement MUST be treated as
 * substantive. Rovo may only propose "editorial" when this guardrail allows it, and the
 * record-impact-decision action re-checks it server-side. When in doubt, substantive.
 */
const norm = (s) => String(s ?? '').toLowerCase().replace(/\s+/g, ' ').trim();
const letters = (s) => norm(s).replace(/[^\p{L}\p{N}]/gu, '');

export const UNITS = ['u', 'iu', 'units', 'unit', 'mg/dl', 'mmol/l', 'ml', '%', 'x', '×', 'min', 'mins', 'minute', 'minutes',
  's', 'sec', 'secs', 'second', 'seconds', 'h', 'hr', 'hrs', 'hour', 'hours', 'day', 'days'];
export const COMPARATORS = ['above', 'below', 'exceed', 'exceeds', 'exceeding', 'over', 'under', 'at least', 'at most',
  'less than', 'greater than', 'more than', 'fewer than', 'up to', 'within', 'no more than', 'no less than',
  'maximum', 'minimum', 'max', 'min', '<', '>', '≤', '≥', '<=', '>=', '='];
export const MODALS = ['shall', 'should', 'must', 'may', 'will', 'can', 'might'];
export const NEGATIONS = ['not', 'never', 'no', 'without', 'unless', 'except', 'cannot', "can't", "don't", "doesn't", "won't"];
export const LOGIC = ['and', 'or', 'if', 'when', 'only', 'before', 'after', 'until', 'while'];

const QTY = /(\d+(?:[.,]\d+)?)\s*(mg\/dl|mmol\/l|iu|units?|u|ml|%|×|x|minutes?|mins?|seconds?|secs?|s|hours?|hrs?|h|days?)?(?![\p{L}])/giu;

/** Every number in the text with its unit, as written ("10" and "10.0" differ on purpose: conservative). */
export function quantities(text) {
  return [...norm(text).matchAll(QTY)].map((m) => `${m[1].replace(',', '.')}${m[2] ? ' ' + m[2] : ''}`).sort();
}

export function counts(text, phrases) {
  const t = ` ${norm(text)} `;
  const out = {};
  for (const p of phrases) {
    const esc = p.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');
    const re = new RegExp(`(?<![\\p{L}\\p{N}])${esc}(?![\\p{L}\\p{N}])`, 'gu');
    const n = (t.match(re) || []).length;
    if (n) out[p] = n;
  }
  return out;
}

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

export const RULES = [
  ['Numbers and quantities', quantities],
  ['Units', (t) => counts(t, UNITS)],
  ['Comparators and limits', (t) => counts(t, COMPARATORS)],
  ['Obligation words (shall/should/must/may)', (t) => counts(t, MODALS)],
  ['Negations', (t) => counts(t, NEGATIONS)],
  ['Conditions and logic words', (t) => counts(t, LOGIC)],
];

export function classifyEdit(before, after) {
  const reasons = [];
  for (const [label, fn] of RULES) {
    const a = fn(before);
    const b = fn(after);
    if (!same(a, b)) reasons.push(`${label} changed: ${JSON.stringify(a)} → ${JSON.stringify(b)}`);
  }
  const mustBeSubstantive = reasons.length > 0;
  const trivial = !mustBeSubstantive && letters(before) === letters(after);
  return {
    trivial,
    mustBeSubstantive,
    reasons: mustBeSubstantive
      ? reasons
      : [trivial ? 'Only whitespace, case or punctuation changed.' : 'No numbers, units, limits, obligations, negations or conditions changed. Needs human judgment.'],
    allowedDecisions: mustBeSubstantive ? ['substantive'] : ['editorial', 'substantive'],
  };
}

/** Combine the guardrail results of several field edits in one change. */
export function combineGuards(edits) {
  const guards = edits.map((e) => ({ field: e.field, ...classifyEdit(e.before, e.after) }));
  const mustBeSubstantive = guards.some((g) => g.mustBeSubstantive);
  return {
    mustBeSubstantive,
    trivial: guards.length > 0 && guards.every((g) => g.trivial),
    reasons: guards.flatMap((g) => g.reasons.map((r) => (guards.length > 1 ? `${g.field}: ${r}` : r))),
    allowedDecisions: mustBeSubstantive ? ['substantive'] : ['editorial', 'substantive'],
  };
}

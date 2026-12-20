import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { analyse, testResult, DEFAULT_CONFIG } from '../src/lib/gaps.js';
import { normaliseIssue } from '../src/lib/normalise.js';
import { REQUIREMENTS, TESTS, RISKS, STALE_EDITS, EXPECTED, EXPECTED_SEVERITY } from '../src/lib/seedData.js';

/** Build normalised issues the way Jira returns them after the seeder runs. */
export function demoIssues() {
  const t0 = Date.parse('2026-12-15T10:00:00Z');
  const staleTime = new Date(t0 + 120_000).toISOString();
  const created = new Date(t0).toISOString();
  const issues = new Map();
  const add = (ref, role, summary, labels) => {
    const hasResult = labels.includes('result-pass') || labels.includes('result-fail');
    issues.set(ref, {
      key: ref, summary, role, status: 'To Do', statusCategory: 'new', labels, links: [], created,
      specChangedAt: null, labelResultAt: hasResult ? created : null, resultChangedAt: hasResult ? created : null, verification: null,
      safety: labels.includes('safety-critical'), severity: (labels.find((l) => l.startsWith('severity-')) || '').replace('severity-', '') || null,
    });
  };

  for (const [ref, s, safety] of REQUIREMENTS) add(ref, 'requirement', s, ['requirement', ...(safety ? ['safety-critical'] : [])]);
  for (const [ref, s, , r] of TESTS) add(ref, 'test', s, ['test', ...(r === 'pass' ? ['result-pass'] : r === 'fail' ? ['result-fail'] : [])]);
  for (const [ref, s, sev] of RISKS) add(ref, 'risk', s, ['risk', `severity-${sev}`]);

  const link = (a, b) => {
    issues.get(a).links.push(b);
    issues.get(b).links.push(a);
  };
  for (const [ref, , reqs] of TESTS) reqs.forEach((r) => link(ref, r));
  for (const [ref, , , reqs] of RISKS) reqs.forEach((r) => link(ref, r));
  for (const [ref] of STALE_EDITS) issues.get(ref).specChangedAt = staleTime;
  return [...issues.values()];
}

const count = (report, key) => {
  const c = {};
  for (const g of report.gaps) c[g[key]] = (c[g[key]] || 0) + 1;
  return c;
};

test('demo dataset produces exactly the planned gaps and severities', () => {
  const report = analyse(demoIssues());
  assert.deepEqual(count(report, 'type'), EXPECTED);
  assert.deepEqual(report.summary.bySeverity, EXPECTED_SEVERITY);
  assert.equal(report.summary.requirements, 22);
  assert.equal(report.summary.tests, 20);
  assert.equal(report.summary.risks, 10);
  assert.equal(report.summary.coverage, 73);
  assert.equal(report.summary.gapCount, 11);
  assert.equal(report.summary.auditReady, false);
});

test('specific gaps point at the right items', () => {
  const report = analyse(demoIssues());
  const find = (type) => report.gaps.filter((g) => g.type === type).map((g) => g.issueKey).sort();
  assert.deepEqual(find('REQ_NO_TEST'), ['R-19', 'R-20', 'R-21']);
  assert.deepEqual(find('RISK_UNMITIGATED'), ['K-08', 'K-09']);
  assert.deepEqual(find('RISK_CONTROL_UNVERIFIED'), ['K-05', 'K-07']);
  assert.deepEqual(find('STALE_EVIDENCE'), ['R-05']);
  assert.deepEqual(find('ORPHAN_TEST'), ['T-19']);
  assert.equal(report.gaps[0].severity, 'high');
  // Safety-first ordering inside a severity band.
  const high = report.gaps.filter((g) => g.severity === 'high');
  const firstNonSafety = high.findIndex((g) => !g.safety);
  assert.ok(firstNonSafety === -1 || high.slice(firstNonSafety).every((g) => !g.safety));
});

const T = '2026-01-01T00:00:00Z';
const LATER = '2026-01-02T00:00:00Z';
const EVEN_LATER = '2026-01-03T00:00:00Z';
const base = { status: 'Done', statusCategory: 'done', created: T, specChangedAt: null, labelResultAt: null, resultChangedAt: null, verification: null };
const req = (o = {}) => ({ ...base, key: 'A-1', summary: 'req', role: 'requirement', labels: ['requirement'], links: ['A-2'], ...o });
const tst = (o = {}) => ({ ...base, key: 'A-2', summary: 'test', role: 'test', labels: ['test', 'result-pass'], links: ['A-1'], labelResultAt: LATER, resultChangedAt: LATER, ...o });

test('a fully traced project is audit ready', () => {
  const report = analyse([
    req({ links: ['A-2', 'A-3'] }),
    tst(),
    { ...base, key: 'A-3', summary: 'risk', role: 'risk', labels: ['risk'], links: ['A-1'] },
  ]);
  assert.equal(report.summary.gapCount, 0);
  assert.equal(report.summary.coverage, 100);
  assert.equal(report.summary.auditReady, true);
});

test('empty project is not audit ready and has zero coverage', () => {
  const r = analyse([]);
  assert.equal(r.summary.auditReady, false);
  assert.equal(r.summary.coverage, 0);
});

test('1.3a: a Done test with no pass label is not passed unless doneCountsAsPass', () => {
  const t = tst({ labels: ['test'], labelResultAt: null, resultChangedAt: null });
  assert.equal(testResult(t), 'not-run');
  assert.equal(testResult(t, { ...DEFAULT_CONFIG, doneCountsAsPass: true }), 'passed');
  const r = analyse([req(), t]);
  assert.equal(r.summary.auditReady, false);
  assert.equal(r.gaps[0].type, 'TEST_NOT_RUN');
  assert.equal(r.gaps[0].severity, 'high');
});

/** Raw Jira JSON helpers for normaliseIssue. */
const history = (created, items) => ({ id: String(Date.parse(created)), created, items });
const rawIssue = (key, labels, histories, extra = {}) => ({
  key,
  fields: { summary: key, labels, status: { name: 'To Do', statusCategory: { key: 'new' } }, created: T, updated: EVEN_LATER, issuelinks: [] },
  changelog: { histories },
  ...extra,
});

test('1.3b: a comment or unrelated label on a passing test does not hide stale evidence', () => {
  const testRaw = rawIssue('A-2', ['test', 'result-pass'], [
    history(T, [{ field: 'labels', fromString: 'test', toString: 'test result-pass' }]),
    history(EVEN_LATER, [{ field: 'labels', fromString: 'test result-pass', toString: 'test result-pass ui' }]),
  ]);
  const reqRaw = rawIssue('A-1', ['requirement'], [history(LATER, [{ field: 'description', fromString: 'a', toString: 'b' }])]);
  const t = { ...normaliseIssue(testRaw), links: ['A-1'] };
  const r = { ...normaliseIssue(reqRaw), links: ['A-2'] };
  assert.equal(t.resultChangedAt, T);
  const report = analyse([r, t]);
  assert.deepEqual(report.gaps.map((g) => g.type), ['STALE_EVIDENCE']);
});

test('1.3b: a requirement created after its passing test and never edited is not stale', () => {
  const t = { ...normaliseIssue(rawIssue('A-2', ['test', 'result-pass'], [])), links: ['A-1'] };
  const reqRaw = rawIssue('A-1', ['requirement'], []);
  reqRaw.fields.created = EVEN_LATER;
  const r = { ...normaliseIssue(reqRaw), links: ['A-2'] };
  assert.equal(r.specChangedAt, null);
  assert.equal(analyse([r, t]).summary.gapCount, 0);
});

test('1.3b: edited after the pass is stale; edited before the pass is not', () => {
  assert.equal(analyse([req({ specChangedAt: EVEN_LATER }), tst()]).gaps[0]?.type, 'STALE_EVIDENCE');
  assert.equal(analyse([req({ specChangedAt: T }), tst()]).summary.gapCount, 0);
});

test('1.3c: stale evidence on a safety-critical requirement is high, otherwise medium', () => {
  const safe = analyse([req({ specChangedAt: EVEN_LATER, safety: true, labels: ['requirement', 'safety-critical'] }), tst()]);
  assert.equal(safe.gaps[0].severity, 'high');
  assert.equal(safe.gaps[0].safety, true);
  assert.equal(analyse([req({ specChangedAt: EVEN_LATER }), tst()]).gaps[0].severity, 'medium');
});

test('1.3c: a placeholder test cannot make a project audit ready', () => {
  const r = analyse([req(), tst({ labels: ['test'], labelResultAt: null, resultChangedAt: null, statusCategory: 'new' })]);
  assert.equal(r.summary.auditReady, false);
  assert.equal(r.gaps[0].severity, 'high');
  // With a passing test beside it, an unrun extra test is only medium.
  const r2 = analyse([req({ links: ['A-2', 'A-3'] }), tst(), tst({ key: 'A-3', labels: ['test'], labelResultAt: null, resultChangedAt: null })]);
  assert.equal(r2.gaps[0].severity, 'medium');
});

test('1.3d: risk-acceptable with no controls gives no gap and state accepted', () => {
  const risk = { ...base, key: 'K-1', summary: 'risk', role: 'risk', labels: ['risk', 'risk-acceptable'], links: [] };
  const r = analyse([req(), tst(), risk]);
  assert.equal(r.gaps.length, 0);
  assert.equal(r.risks[0].state, 'accepted');
  assert.equal(r.summary.acceptedRisks, 1);
  const r2 = analyse([req(), tst(), { ...risk, labels: ['risk'] }]);
  assert.equal(r2.gaps[0].type, 'RISK_UNMITIGATED');
});

test('1.3f: output is identical for 50 random input orders', () => {
  const issues = demoIssues();
  const hash = (x) => createHash('sha256').update(JSON.stringify(x)).digest('hex');
  const want = hash(analyse(issues));
  let seed = 7;
  const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31);
  for (let i = 0; i < 50; i++) {
    const shuffled = issues.map((x) => ({ ...x, links: [...x.links].sort(() => rnd() - 0.5) })).sort(() => rnd() - 0.5);
    assert.equal(hash(analyse(shuffled)), want);
  }
});

test('2.2: the newer of verification record and result labels wins', () => {
  const v = (result, recordedAt) => ({ result, recordedAt, build: '2.1.0' });
  assert.equal(testResult(tst({ labels: ['test', 'result-fail'], labelResultAt: T, verification: v('pass', LATER) })), 'passed');
  assert.equal(testResult(tst({ labels: ['test', 'result-fail'], labelResultAt: EVEN_LATER, verification: v('pass', LATER) })), 'failed');
  assert.equal(testResult(tst({ labels: ['test'], labelResultAt: null, verification: v('pass', LATER) })), 'passed');
  const raw = rawIssue('A-2', ['test'], [], { properties: { 'traceguard-verification': { result: 'pass', build: '2.1.0', recordedAt: LATER, tester: 'abc' } } });
  const n = normaliseIssue(raw);
  assert.equal(n.verification.build, '2.1.0');
  assert.equal(n.resultChangedAt, LATER);
});

test('1.3h: the truncated flag carries through to the summary', () => {
  assert.equal(analyse(demoIssues(), undefined, { truncated: true }).summary.truncated, true);
  assert.equal(analyse(demoIssues()).summary.truncated, false);
});

test('2.1: editorial decisions clear stale evidence only for the edit they cover', () => {
  const issues = [req({ specChangedAt: EVEN_LATER }), tst()];
  const editorial = { 'A-1': { decision: 'editorial', changeAt: EVEN_LATER } };
  assert.equal(analyse(issues, undefined, { impactDecisions: editorial }).summary.gapCount, 0);
  // A newer edit after the decision makes it stale again.
  const newer = [req({ specChangedAt: '2026-01-04T00:00:00Z' }), tst()];
  assert.equal(analyse(newer, undefined, { impactDecisions: editorial }).gaps[0].type, 'STALE_EVIDENCE');
  // A substantive decision never clears stale evidence.
  const substantive = { 'A-1': { decision: 'substantive', changeAt: EVEN_LATER } };
  assert.equal(analyse(issues, undefined, { impactDecisions: substantive }).gaps[0].type, 'STALE_EVIDENCE');
  // The flag label is covered too.
  const flagged = [req({ specChangedAt: EVEN_LATER, labels: ['requirement', 'needs-reverification'] }), tst()];
  assert.equal(analyse(flagged, undefined, { impactDecisions: editorial }).summary.gapCount, 0);
});

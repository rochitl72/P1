import { test } from 'node:test';
import assert from 'node:assert/strict';
import { analyse } from '../src/lib/gaps.js';
import { REQUIREMENTS, TESTS, RISKS, STALE_EDITS, EXPECTED } from '../src/lib/seedData.js';

/** Build normalised issues the way Jira would return them after the seeder runs. */
function demoIssues() {
  const t0 = Date.parse('2026-12-15T10:00:00Z');
  const linkTime = new Date(t0 + 60_000).toISOString();
  const staleTime = new Date(t0 + 120_000).toISOString();
  const created = new Date(t0).toISOString();
  const issues = new Map();
  const add = (ref, role, summary, labels) =>
    issues.set(ref, { key: ref, summary, role, status: 'To Do', statusCategory: 'new', labels, links: [], created, specChangedAt: created, resultChangedAt: created });

  for (const [ref, s, safety] of REQUIREMENTS) add(ref, 'requirement', s, ['requirement', ...(safety ? ['safety-critical'] : [])]);
  for (const [ref, s, , r] of TESTS) add(ref, 'test', s, ['test', ...(r === 'pass' ? ['result-pass'] : r === 'fail' ? ['result-fail'] : [])]);
  for (const [ref, s, sev] of RISKS) add(ref, 'risk', s, ['risk', `severity-${sev}`]);

  const link = (a, b) => {
    issues.get(a).links.push(b);
    issues.get(b).links.push(a);
    // Linking bumps "updated"; tests have no result changelog so the seeder relies on updated.
    issues.get(a).resultChangedAt = linkTime;
    issues.get(b).resultChangedAt = linkTime;
  };
  for (const [ref, , reqs] of TESTS) reqs.forEach((r) => link(ref, r));
  for (const [ref, , , reqs] of RISKS) reqs.forEach((r) => link(ref, r));
  for (const [ref] of STALE_EDITS) issues.get(ref).specChangedAt = staleTime;
  return [...issues.values()];
}

test('demo dataset produces exactly the planned gaps', () => {
  const report = analyse(demoIssues());
  const counts = {};
  for (const g of report.gaps) counts[g.type] = (counts[g.type] || 0) + 1;
  assert.deepEqual(counts, EXPECTED);
  assert.equal(report.summary.requirements, 22);
  assert.equal(report.summary.tests, 20);
  assert.equal(report.summary.risks, 10);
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
});

test('a fully traced project is audit ready', () => {
  const t = '2026-01-01T00:00:00Z';
  const later = '2026-01-02T00:00:00Z';
  const base = { status: 'Done', statusCategory: 'done', created: t, specChangedAt: t, resultChangedAt: later };
  const report = analyse([
    { ...base, key: 'A-1', summary: 'req', role: 'requirement', labels: ['requirement'], links: ['A-2', 'A-3'] },
    { ...base, key: 'A-2', summary: 'test', role: 'test', labels: ['test', 'result-pass'], links: ['A-1'] },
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

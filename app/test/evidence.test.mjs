import { test } from 'node:test';
import assert from 'node:assert/strict';
import { evidenceHash, evidenceHtml, evidenceTitle } from '../src/lib/evidence.js';
import { analyse, DEFAULT_CONFIG, ENGINE_VERSION } from '../src/lib/gaps.js';
import { demoIssues } from './helpers/demo.mjs';

const input = () => ({ issues: demoIssues(), config: DEFAULT_CONFIG, decisions: {}, engineVersion: ENGINE_VERSION });

test('evidence hash is stable for the same input, in any order', () => {
  const a = evidenceHash(input());
  const shuffled = input();
  shuffled.issues.reverse();
  shuffled.issues.forEach((i) => i.links.reverse());
  assert.equal(evidenceHash(shuffled), a);
  assert.match(a, /^[0-9a-f]{64}$/);
});

test('evidence hash changes when any input field changes', () => {
  const a = evidenceHash(input());
  const variants = [
    (x) => { x.issues[0].labels.push('x'); },
    (x) => { x.issues[0].specChangedAt = '2027-01-01T00:00:00Z'; },
    (x) => { x.issues[30].verification = { result: 'pass', recordedAt: '2027-01-01T00:00:00Z' }; },
    (x) => { x.issues[1].links.push('T-19'); },
    (x) => { x.issues[2].summary += '!'; },
    (x) => { x.config = { ...x.config, doneCountsAsPass: true }; },
    (x) => { x.decisions = { 'R-05': { decision: 'editorial', changeAt: '2027-01-01T00:00:00Z' } }; },
    (x) => { x.engineVersion = '9.9.9'; },
  ];
  for (const v of variants) {
    const x = input();
    v(x);
    assert.notEqual(evidenceHash(x), a);
  }
});

test('evidence HTML has provenance, decisions, verification and accepted-risk sections, and escapes input', () => {
  const issues = demoIssues();
  issues[0].summary = '<script>alert(1)</script>';
  const t = issues.find((i) => i.key === 'T-01');
  t.verification = { result: 'pass', build: '2.1.0', testerName: 'Ada', recordedAt: '2026-12-20T10:00:00Z' };
  const k = issues.find((i) => i.key === 'K-08');
  k.labels.push('risk-acceptable');
  const decisions = { 'R-13': { decision: 'editorial', rationale: 'Typo fix only, no change in behaviour.', actorName: 'Ada', at: '2026-12-20T10:00:00Z', changeAt: '2026-12-20T09:00:00Z' } };
  const report = analyse(issues, DEFAULT_CONFIG, { impactDecisions: decisions });
  const html = evidenceHtml({ projectKey: 'IPUMP', release: '2.1', report, base: 'https://x.atlassian.net', generatedBy: { displayName: 'Ada', accountId: 'abc' }, hash: 'f'.repeat(64), decisions });
  for (const h of ['Provenance', 'Change-impact decisions', 'Verification records', 'Accepted risks', 'Sign-off', 'Input hash']) assert.ok(html.includes(h), h);
  assert.ok(!html.includes('<script>'));
  assert.ok(html.includes('&lt;script&gt;'));
  assert.ok(html.includes('2.1.0'));
  assert.ok(html.includes('K-08'));
  assert.equal(evidenceTitle('IPUMP', '2.1'), 'TraceGuard evidence · IPUMP · 2.1');
  assert.equal(evidenceTitle('IPUMP'), 'TraceGuard evidence · IPUMP · current');
});

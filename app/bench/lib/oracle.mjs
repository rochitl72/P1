// The auditor. Written from the rules in the brief's Appendix B1, NOT by importing src/lib/gaps.js,
// and run on the simulation's true state (real spec edits and real test results), not on Jira JSON.
// If the engine and the oracle disagree, one of them is wrong; that is the point.

import { linkedKeys } from './world.mjs';

const role = (issue) =>
  issue.labels.includes('requirement') ? 'requirement' : issue.labels.includes('test') ? 'test' : issue.labels.includes('risk') ? 'risk' : null;

/** The true result of a test: its newest recorded result, else not-run. A closed status never counts. */
function truth(test) {
  const last = test.results.reduce((a, r) => (!a || r.t >= a.t ? r : a), null);
  if (!last) return { result: 'not-run', passAt: null };
  return { result: last.result === 'pass' ? 'passed' : 'failed', passAt: last.result === 'pass' ? last.t : null };
}

export function oracle(world) {
  const gaps = [];
  const add = (type, severity, issueKey, relatedKey = null) => gaps.push({ type, severity, issueKey, relatedKey });
  const roles = new Map();
  for (const i of world.issues.values()) {
    const r = role(i);
    if (r) roles.set(i.key, r);
  }
  const linkedOf = (key, r) => linkedKeys(world, key).filter((k) => roles.get(k) === r).sort();
  const hasPass = (reqKey) => linkedOf(reqKey, 'test').some((t) => truth(world.issues.get(t)).result === 'passed');

  for (const [key, r] of roles) {
    const issue = world.issues.get(key);
    if (r === 'requirement') {
      const tests = linkedOf(key, 'test');
      if (tests.length === 0) add('REQ_NO_TEST', 'high', key);
      const results = tests.map((t) => ({ key: t, ...truth(world.issues.get(t)) }));
      const anyPass = results.some((x) => x.result === 'passed');
      for (const x of results) {
        if (x.result === 'failed') add('TEST_FAILED', 'high', key, x.key);
        if (x.result === 'not-run') add('TEST_NOT_RUN', anyPass ? 'medium' : 'high', key, x.key);
      }
      if (anyPass) {
        const newestPass = Math.max(...results.filter((x) => x.result === 'passed').map((x) => x.passAt));
        const lastEdit = issue.specEdits.length ? Math.max(...issue.specEdits.map((e) => e.t)) : null;
        const d = world.decisions[key];
        const covered = d && d.decision === 'editorial' && lastEdit !== null && d.changeAt >= lastEdit;
        const stale = (lastEdit !== null && lastEdit > newestPass) || issue.labels.includes('needs-reverification');
        if (stale && !covered) add('STALE_EVIDENCE', issue.labels.includes('safety-critical') ? 'high' : 'medium', key);
      }
    } else if (r === 'risk') {
      const controls = linkedOf(key, 'requirement');
      if (controls.length === 0) {
        if (!issue.labels.includes('risk-acceptable')) add('RISK_UNMITIGATED', 'high', key);
      } else if (!controls.some(hasPass)) {
        add('RISK_CONTROL_UNVERIFIED', 'high', key);
      }
    } else if (r === 'test') {
      if (linkedOf(key, 'requirement').length === 0) add('ORPHAN_TEST', 'low', key);
    }
  }
  return gaps;
}

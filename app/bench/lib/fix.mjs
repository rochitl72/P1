// The team's loop, identical for every contender: fix every gap the tool reports, perfectly.
// Assumptions (stated in RESULTS.md): every re-run passes, every new test passes, and editorial
// edits are always classified correctly (the guardrail + agent + human get it right).

import { linkedKeys, createTest, createRequirement, recordResult, link, removeLabel } from './world.mjs';

const MIN = 60_000;

export function applyFixes(world, gaps, t0) {
  let t = t0;
  const tick = () => (t += MIN);
  const role = (k) => {
    const i = world.issues.get(k);
    if (!i) return null;
    return ['requirement', 'test', 'risk'].find((l) => i.labels.includes(l)) ?? null;
  };
  const testsOf = (reqKey) => linkedKeys(world, reqKey).filter((k) => role(k) === 'test').sort();
  const addPassingTest = (reqKey) => {
    const test = createTest(world, tick(), true);
    link(world, reqKey, test.key);
    recordResult(test, tick(), 'pass');
  };
  const rerunAll = (reqKey) => {
    const tests = testsOf(reqKey);
    if (tests.length === 0) addPassingTest(reqKey);
    for (const k of tests) recordResult(world.issues.get(k), tick(), 'pass');
  };

  const seen = new Set();
  for (const g of gaps) {
    const id = `${g.type}|${g.issueKey}|${g.relatedKey ?? ''}`;
    if (seen.has(id) || !world.issues.has(g.issueKey)) continue;
    seen.add(id);
    const issue = world.issues.get(g.issueKey);
    switch (g.type) {
      case 'REQ_NO_TEST':
        if (testsOf(g.issueKey).length === 0) addPassingTest(g.issueKey);
        else rerunAll(g.issueKey);
        break;
      case 'TEST_FAILED':
      case 'TEST_NOT_RUN':
        if (g.relatedKey && world.issues.has(g.relatedKey)) recordResult(world.issues.get(g.relatedKey), tick(), 'pass');
        else rerunAll(g.issueKey);
        break;
      case 'STALE_EVIDENCE': {
        const last = issue.specEdits.reduce((a, e) => (!a || e.t >= a.t ? e : a), null);
        if (last && last.kind === 'editorial') {
          world.decisions[g.issueKey] = { decision: 'editorial', changeAt: last.t, at: tick(), actorName: 'Sim Reviewer' };
          removeLabel(issue, tick(), 'needs-reverification');
        } else {
          rerunAll(g.issueKey);
        }
        break;
      }
      case 'RISK_UNMITIGATED': {
        const req = createRequirement(world, tick(), true, true);
        link(world, g.issueKey, req.key);
        addPassingTest(req.key);
        break;
      }
      case 'RISK_CONTROL_UNVERIFIED': {
        const controls = linkedKeys(world, g.issueKey).filter((k) => role(k) === 'requirement').sort();
        for (const c of controls) rerunAll(c);
        break;
      }
      case 'ORPHAN_TEST':
        removeLabel(issue, tick(), 'test'); // retire it
        break;
      default:
        break;
    }
  }
}

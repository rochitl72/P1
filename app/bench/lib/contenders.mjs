// The three approaches compared. Each returns a gap list [{ type, severity, issueKey, relatedKey }].

import { toRawIssues } from './jiraJson.mjs';
import { oracle } from './oracle.mjs';

/** TraceGuard: raw Jira JSON -> normaliseIssue -> analyse, exactly as the app runs it. */
export function traceGuard(engine) {
  return (world) => {
    const issues = toRawIssues(world)
      .map((raw) => engine.normaliseIssue(raw, engine.DEFAULT_CONFIG))
      .filter((i) => i.role);
    const impactDecisions = {};
    for (const [k, d] of Object.entries(world.decisions)) impactDecisions[k] = { ...d, changeAt: new Date(d.changeAt).toISOString() };
    const report = engine.analyse(issues, engine.DEFAULT_CONFIG, { impactDecisions });
    return report.gaps.map((g) => ({ type: g.type, severity: g.severity, issueKey: g.issueKey, relatedKey: g.relatedKey ?? null }));
  };
}

/**
 * The common coverage rule, on the same raw JSON: a requirement is covered if any linked test has
 * result-pass or a Done status. It reports only "no passing test" (as REQ_NO_TEST when nothing is
 * linked, else TEST_NOT_RUN on each linked test with no result) and "failed test". A risk is covered
 * if it is linked to any requirement.
 */
export function naive() {
  return (world) => {
    const raw = toRawIssues(world);
    const byKey = new Map(raw.map((r) => [r.key, r]));
    const has = (r, l) => r.fields.labels.includes(l);
    const linked = (r, l) =>
      r.fields.issuelinks
        .map((x) => byKey.get((x.outwardIssue || x.inwardIssue).key))
        .filter((x) => x && has(x, l));
    const gaps = [];
    for (const r of raw) {
      if (has(r, 'requirement')) {
        const tests = linked(r, 'test');
        for (const t of tests) if (has(t, 'result-fail')) gaps.push({ type: 'TEST_FAILED', severity: 'high', issueKey: r.key, relatedKey: t.key });
        const covered = tests.some((t) => has(t, 'result-pass') || t.fields.status.statusCategory.key === 'done');
        if (!covered) {
          if (tests.length === 0) gaps.push({ type: 'REQ_NO_TEST', severity: 'high', issueKey: r.key, relatedKey: null });
          for (const t of tests) {
            if (!has(t, 'result-pass') && !has(t, 'result-fail')) gaps.push({ type: 'TEST_NOT_RUN', severity: 'high', issueKey: r.key, relatedKey: t.key });
          }
        }
      } else if (has(r, 'risk')) {
        if (linked(r, 'requirement').length === 0) gaps.push({ type: 'RISK_UNMITIGATED', severity: 'high', issueKey: r.key, relatedKey: null });
      }
    }
    return gaps;
  };
}

/** A perfect gap list (the oracle itself), but built on an earlier day. */
export const perfect = () => (world) => oracle(world);

/** Do nothing: a reference row, not a contender. */
export const nothing = () => () => [];

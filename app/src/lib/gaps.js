/**
 * TraceGuard gap engine.
 *
 * Plain, deterministic code (no AI). Given Jira issues that carry a role label
 * (requirement / test / risk), it builds the trace graph and reports every gap
 * an auditor would flag under IEC 62304 / ISO 14971 style traceability.
 *
 * Input issues are normalised objects (see normaliseIssue in normalise.js):
 *   { key, summary, role, status, statusCategory, labels, links: [key],
 *     specChangedAt, labelResultAt, resultChangedAt, verification, created, safety, severity }
 *
 * The same issues in any order give byte-identical output.
 */

export const ENGINE_VERSION = '2.0.0';

export const DEFAULT_CONFIG = {
  requirementLabel: 'requirement',
  testLabel: 'test',
  riskLabel: 'risk',
  passLabel: 'result-pass',
  failLabel: 'result-fail',
  acceptableLabel: 'risk-acceptable',
  reverifyLabel: 'needs-reverification',
  // Off by default: a test closed as "Won't do" must not count as passing evidence.
  doneCountsAsPass: false,
};

// Clause references follow IEC 62304:2006+A1:2015 and ISO 14971:2019. Where a sub-clause is
// not certain, the clause group is cited instead.
export const GAP_TYPES = {
  REQ_NO_TEST: {
    severity: 'high',
    title: 'Requirement has no linked test',
    clause: 'IEC 62304 5.7.1 (establish tests for each software requirement); traceability planned under 5.1.1',
  },
  TEST_FAILED: {
    severity: 'high',
    title: 'Linked test failed',
    clause: 'IEC 62304 5.7.2 and clause 9 (anomalies go through the software problem resolution process)',
  },
  TEST_NOT_RUN: {
    severity: 'medium',
    title: 'Linked test has not been run',
    clause: 'IEC 62304 5.7.5 (record of software system testing)',
  },
  STALE_EVIDENCE: {
    severity: 'medium',
    title: 'Requirement changed after its test last passed',
    clause: 'IEC 62304 5.7.3 (retest after changes), 7.4 (risk management of software changes), 8.2 (change control)',
  },
  RISK_UNMITIGATED: {
    severity: 'high',
    title: 'Risk has no risk control (no linked requirement)',
    clause: 'ISO 14971 7.1 (risk control option analysis), for risks not accepted under clause 6 (risk evaluation)',
  },
  RISK_CONTROL_UNVERIFIED: {
    severity: 'high',
    title: 'Risk control exists but none of its tests pass',
    clause: 'ISO 14971 7.2 (implementation and verification of risk control measures); IEC 62304 7.3.1',
  },
  ORPHAN_TEST: {
    severity: 'low',
    title: 'Test is not linked to any requirement',
    clause: 'IEC 62304 5.7 (tests trace to software requirements)',
  },
};

const stamp = (ms) => new Date(ms).toISOString().replace('T', ' ').slice(0, 19) + ' UTC';
const ms = (t) => (t ? Date.parse(t) || 0 : 0);
const byKey = (a, b) => String(a.key ?? a).localeCompare(String(b.key ?? b), 'en', { numeric: true });

const SEVERITY_ORDER = { high: 0, medium: 1, low: 2 };
const TYPE_ORDER = Object.keys(GAP_TYPES);

/**
 * passed / failed / not-run. The newer of the structured verification record and the last
 * result-label change decides. A closed status is not a pass unless config.doneCountsAsPass.
 */
export function testResult(test, config = DEFAULT_CONFIG) {
  const labels = test.labels || [];
  const labelRes = labels.includes(config.failLabel) ? 'failed' : labels.includes(config.passLabel) ? 'passed' : null;
  const v = test.verification;
  const vRes = v ? (v.result === 'pass' ? 'passed' : v.result === 'fail' ? 'failed' : null) : null;
  if (vRes && (!labelRes || ms(v.recordedAt) >= ms(test.labelResultAt))) return vRes;
  if (labelRes) return labelRes;
  if (config.doneCountsAsPass && test.statusCategory === 'done') return 'passed';
  return 'not-run';
}

/** When the result that testResult() reports was recorded. */
export function resultTime(test, config = DEFAULT_CONFIG) {
  const t = Math.max(ms(test.resultChangedAt), ms(test.labelResultAt), ms(test.verification?.recordedAt));
  if (t) return new Date(t).toISOString();
  if (config.doneCountsAsPass && test.statusCategory === 'done') return test.statusChangedAt || test.created || null;
  return null;
}

function gap(type, issue, detail, extra = {}, severity) {
  const def = GAP_TYPES[type];
  return {
    type,
    severity: severity || def.severity,
    safety: false,
    title: def.title,
    clause: def.clause,
    issueKey: issue.key,
    issueSummary: issue.summary,
    detail,
    ...extra,
  };
}

/**
 * Analyse a set of normalised issues and return the trace matrix, gaps and score.
 * ctx.impactDecisions: { [requirementKey]: { decision, changeAt, ... } } from change-impact review.
 * ctx.truncated: true when the input is only the first part of the project.
 */
export function analyse(issues, config = DEFAULT_CONFIG, ctx = {}) {
  config = { ...DEFAULT_CONFIG, ...(config || {}) };
  const sorted = [...issues].sort(byKey).map((i) => ({ ...i, links: [...new Set(i.links || [])].sort(byKey) }));
  const map = new Map(sorted.map((i) => [i.key, i]));
  const requirements = sorted.filter((i) => i.role === 'requirement');
  const tests = sorted.filter((i) => i.role === 'test');
  const risks = sorted.filter((i) => i.role === 'risk');
  const decisions = ctx.impactDecisions || {};

  const linked = (issue, role) => issue.links.map((k) => map.get(k)).filter((x) => x && x.role === role);

  const gaps = [];
  const matrix = [];

  for (const req of requirements) {
    const reqTests = linked(req, 'test');
    const reqRisks = linked(req, 'risk');
    const critical = req.safety || reqRisks.some((r) => r.severity === 'critical');
    const results = reqTests.map((t) => ({
      key: t.key,
      summary: t.summary,
      result: testResult(t, config),
      resultChangedAt: resultTime(t, config),
      verification: t.verification || null,
    }));
    const passed = results.filter((r) => r.result === 'passed');
    const reqGaps = [];
    const extra = { safety: !!critical };

    if (reqTests.length === 0) {
      reqGaps.push(gap('REQ_NO_TEST', req, `${req.key} "${req.summary}" has no test linked to it.`, extra));
    }
    for (const r of results) {
      if (r.result === 'failed') {
        reqGaps.push(gap('TEST_FAILED', req, `Test ${r.key} "${r.summary}" failed.`, { ...extra, relatedKey: r.key }));
      } else if (r.result === 'not-run') {
        // A placeholder test must not make an unverified requirement look nearly done.
        const sev = passed.length ? 'medium' : 'high';
        const why = passed.length ? '' : ` ${req.key} has no passing test yet, so it is not verified.`;
        reqGaps.push(gap('TEST_NOT_RUN', req, `Test ${r.key} "${r.summary}" has no recorded result.${why}`, { ...extra, relatedKey: r.key }, sev));
      }
    }

    const decision = decisions[req.key] || null;
    let staleCleared = false;
    if (passed.length > 0) {
      const flagged = req.labels.includes(config.reverifyLabel);
      const lastPass = Math.max(...passed.map((r) => ms(r.resultChangedAt)));
      const changed = ms(req.specChangedAt);
      const editorialCovers = decision && decision.decision === 'editorial' && ms(decision.changeAt) >= changed;
      const sev = req.safety ? 'high' : 'medium';
      const editedAfterPass = changed && changed > lastPass;
      if ((flagged || editedAfterPass) && editorialCovers) {
        staleCleared = true;
      } else if (editedAfterPass) {
        reqGaps.push(
          gap('STALE_EVIDENCE', req, `${req.key} was edited on ${stamp(changed)}, after its last passing test result on ${lastPass ? stamp(lastPass) : 'an unknown date'}.`, extra, sev),
        );
      } else if (flagged) {
        reqGaps.push(
          gap('STALE_EVIDENCE', req, `${req.key} was edited after its tests passed; the TraceGuard live guard flagged it for re-verification.`, extra, sev),
        );
      }
    }

    const verified = reqTests.length > 0 && reqGaps.length === 0;
    gaps.push(...reqGaps);
    matrix.push({
      key: req.key,
      summary: req.summary,
      safety: req.safety,
      status: req.status,
      tests: results,
      risks: reqRisks.map((r) => ({ key: r.key, summary: r.summary, severity: r.severity })),
      verified,
      gapCount: reqGaps.length,
      specChangedAt: req.specChangedAt || null,
      impactDecision: decision
        ? { decision: decision.decision, changeAt: decision.changeAt, actorName: decision.actorName, at: decision.at, rationale: decision.rationale, clearsStale: staleCleared }
        : null,
    });
  }

  const riskRows = [];
  for (const risk of risks) {
    const controls = linked(risk, 'requirement');
    const extra = { safety: risk.severity === 'critical' };
    let state = 'controlled';
    if (controls.length === 0) {
      if (risk.labels.includes(config.acceptableLabel)) {
        // ISO 14971 clause 6: risks judged acceptable need no control. The rationale lives in the risk management file.
        state = 'accepted';
      } else {
        state = 'unmitigated';
        gaps.push(gap('RISK_UNMITIGATED', risk, `Risk ${risk.key} "${risk.summary}" has no linked requirement acting as a risk control.`, extra));
      }
    } else {
      const anyVerifiedControl = controls.some((c) => linked(c, 'test').some((t) => testResult(t, config) === 'passed'));
      if (!anyVerifiedControl) {
        state = 'unverified';
        gaps.push(
          gap('RISK_CONTROL_UNVERIFIED', risk, `Risk ${risk.key} is controlled by ${controls.map((c) => c.key).join(', ')}, but none of those have a passing test.`, extra),
        );
      }
    }
    riskRows.push({ key: risk.key, summary: risk.summary, severity: risk.severity, state, controls: controls.map((c) => c.key) });
  }

  for (const t of tests) {
    if (linked(t, 'requirement').length === 0) {
      gaps.push(gap('ORPHAN_TEST', t, `Test ${t.key} "${t.summary}" does not trace to any requirement.`));
    }
  }

  // Severity first, then safety-critical items, then key: safety-first ordering lives in code.
  gaps.sort(
    (a, b) =>
      SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity] ||
      Number(b.safety) - Number(a.safety) ||
      a.issueKey.localeCompare(b.issueKey, 'en', { numeric: true }) ||
      TYPE_ORDER.indexOf(a.type) - TYPE_ORDER.indexOf(b.type) ||
      String(a.relatedKey || '').localeCompare(String(b.relatedKey || ''), 'en', { numeric: true }),
  );

  const verifiedCount = matrix.filter((m) => m.verified).length;
  const controlledRisks = riskRows.filter((r) => r.state === 'controlled').length;
  const acceptedRisks = riskRows.filter((r) => r.state === 'accepted').length;
  const needControl = risks.length - acceptedRisks;
  const coverage = requirements.length ? Math.round((verifiedCount / requirements.length) * 100) : 0;
  const riskCoverage = needControl ? Math.round((controlledRisks / needControl) * 100) : 100;
  const bySeverity = { high: 0, medium: 0, low: 0 };
  for (const g of gaps) bySeverity[g.severity] += 1;

  return {
    summary: {
      engineVersion: ENGINE_VERSION,
      requirements: requirements.length,
      tests: tests.length,
      risks: risks.length,
      verifiedRequirements: verifiedCount,
      controlledRisks,
      acceptedRisks,
      coverage,
      riskCoverage,
      gapCount: gaps.length,
      bySeverity,
      safetyHigh: gaps.filter((g) => g.severity === 'high' && g.safety).length,
      auditReady: bySeverity.high === 0 && requirements.length > 0,
      truncated: !!ctx.truncated,
    },
    matrix,
    risks: riskRows,
    gaps,
  };
}

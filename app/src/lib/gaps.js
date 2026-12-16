/**
 * TraceGuard gap engine.
 *
 * Plain, deterministic code (no AI). Given Jira issues that carry a role label
 * (requirement / test / risk), it builds the trace graph and reports every gap
 * an auditor would flag under IEC 62304 / ISO 14971 style traceability.
 *
 * Input issues are normalised objects (see normaliseIssue in jira.js):
 *   { key, summary, role, status, statusCategory, labels, links: [key],
 *     specChangedAt, resultChangedAt, created, safety, severity }
 */

export const DEFAULT_CONFIG = {
  requirementLabel: 'requirement',
  testLabel: 'test',
  riskLabel: 'risk',
  passLabel: 'result-pass',
  failLabel: 'result-fail',
};

export const GAP_TYPES = {
  REQ_NO_TEST: {
    severity: 'high',
    title: 'Requirement has no linked test',
    clause: 'IEC 62304 5.7.4 / 5.1.1 traceability: every software requirement must be verified',
  },
  TEST_FAILED: {
    severity: 'high',
    title: 'Linked test failed',
    clause: 'IEC 62304 5.7.5: anomalies found in verification must be resolved before release',
  },
  TEST_NOT_RUN: {
    severity: 'medium',
    title: 'Linked test has not been run',
    clause: 'IEC 62304 5.7.5: verification results must be recorded',
  },
  STALE_EVIDENCE: {
    severity: 'medium',
    title: 'Requirement changed after its test last passed',
    clause: 'IEC 62304 7.4 / 8.2: changed items need re-verification (regression evidence)',
  },
  RISK_UNMITIGATED: {
    severity: 'high',
    title: 'Risk has no risk control (no linked requirement)',
    clause: 'ISO 14971 7.1 / IEC 62304 7.2: each hazardous situation needs a risk control measure',
  },
  RISK_CONTROL_UNVERIFIED: {
    severity: 'high',
    title: 'Risk control exists but none of its tests pass',
    clause: 'ISO 14971 7.2 / IEC 62304 7.3: risk control measures must be verified',
  },
  ORPHAN_TEST: {
    severity: 'low',
    title: 'Test is not linked to any requirement',
    clause: 'IEC 62304 5.7: tests should trace back to a requirement',
  },
};

const stamp = (ms) => new Date(ms).toISOString().replace('T', ' ').slice(0, 16) + ' UTC';

const SEVERITY_ORDER = { high: 0, medium: 1, low: 2 };

export function testResult(test, config = DEFAULT_CONFIG) {
  if (test.labels.includes(config.failLabel)) return 'failed';
  if (test.labels.includes(config.passLabel)) return 'passed';
  if (test.statusCategory === 'done') return 'passed';
  return 'not-run';
}

function gap(type, issue, detail, extra = {}) {
  const def = GAP_TYPES[type];
  return {
    type,
    severity: def.severity,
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
 */
export function analyse(issues, config = DEFAULT_CONFIG) {
  const byKey = new Map(issues.map((i) => [i.key, i]));
  const requirements = issues.filter((i) => i.role === 'requirement');
  const tests = issues.filter((i) => i.role === 'test');
  const risks = issues.filter((i) => i.role === 'risk');

  const linked = (issue, role) =>
    issue.links.map((k) => byKey.get(k)).filter((x) => x && x.role === role);

  const gaps = [];
  const matrix = [];

  for (const req of requirements) {
    const reqTests = linked(req, 'test');
    const reqRisks = linked(req, 'risk');
    const results = reqTests.map((t) => ({ key: t.key, summary: t.summary, result: testResult(t, config), resultChangedAt: t.resultChangedAt }));
    const reqGaps = [];

    if (reqTests.length === 0) {
      reqGaps.push(gap('REQ_NO_TEST', req, `${req.key} "${req.summary}" has no test linked to it.`));
    }
    for (const r of results) {
      if (r.result === 'failed') {
        reqGaps.push(gap('TEST_FAILED', req, `Test ${r.key} "${r.summary}" failed.`, { relatedKey: r.key }));
      } else if (r.result === 'not-run') {
        reqGaps.push(gap('TEST_NOT_RUN', req, `Test ${r.key} "${r.summary}" has no recorded result.`, { relatedKey: r.key }));
      }
    }
    const passed = results.filter((r) => r.result === 'passed');
    if (passed.length > 0) {
      const flagged = req.labels.includes('needs-reverification');
      const lastPass = Math.max(...passed.map((r) => Date.parse(r.resultChangedAt || 0) || 0));
      const changed = Date.parse(req.specChangedAt || 0) || 0;
      if (flagged) {
        reqGaps.push(
          gap('STALE_EVIDENCE', req, `${req.key} was edited after its tests passed; the TraceGuard live guard flagged it for re-verification.`),
        );
      } else if (lastPass && changed > lastPass) {
        reqGaps.push(
          gap('STALE_EVIDENCE', req, `${req.key} was edited on ${stamp(changed)}, after its last passing test run on ${stamp(lastPass)}.`),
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
      risks: reqRisks.map((r) => ({ key: r.key, summary: r.summary })),
      verified,
      gapCount: reqGaps.length,
    });
  }

  const riskRows = [];
  for (const risk of risks) {
    const controls = linked(risk, 'requirement');
    let state = 'controlled';
    if (controls.length === 0) {
      state = 'unmitigated';
      gaps.push(gap('RISK_UNMITIGATED', risk, `Risk ${risk.key} "${risk.summary}" has no linked requirement acting as a risk control.`));
    } else {
      const anyVerifiedControl = controls.some((c) =>
        linked(c, 'test').some((t) => testResult(t, config) === 'passed'),
      );
      if (!anyVerifiedControl) {
        state = 'unverified';
        gaps.push(
          gap(
            'RISK_CONTROL_UNVERIFIED',
            risk,
            `Risk ${risk.key} is controlled by ${controls.map((c) => c.key).join(', ')}, but none of those have a passing test.`,
          ),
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

  gaps.sort((a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity] || a.issueKey.localeCompare(b.issueKey, undefined, { numeric: true }));

  const verifiedCount = matrix.filter((m) => m.verified).length;
  const controlledRisks = riskRows.filter((r) => r.state === 'controlled').length;
  const coverage = requirements.length ? Math.round((verifiedCount / requirements.length) * 100) : 0;
  const riskCoverage = risks.length ? Math.round((controlledRisks / risks.length) * 100) : 100;
  const bySeverity = { high: 0, medium: 0, low: 0 };
  for (const g of gaps) bySeverity[g.severity] += 1;

  return {
    summary: {
      requirements: requirements.length,
      tests: tests.length,
      risks: risks.length,
      verifiedRequirements: verifiedCount,
      controlledRisks,
      coverage,
      riskCoverage,
      gapCount: gaps.length,
      bySeverity,
      auditReady: gaps.filter((g) => g.severity === 'high').length === 0 && requirements.length > 0,
    },
    matrix,
    risks: riskRows,
    gaps,
  };
}

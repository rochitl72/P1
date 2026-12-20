/**
 * Audit evidence pack: canonical input hash and Confluence storage-format page.
 * Pure (no Forge imports) so it is unit-tested and reproducible outside Forge.
 */
import { createHash } from 'node:crypto';

const byKey = (a, b) => String(a.key).localeCompare(String(b.key), 'en', { numeric: true });

/** Stable JSON: object keys sorted at every level. */
function canonical(x) {
  if (Array.isArray(x)) return x.map(canonical);
  if (x && typeof x === 'object') {
    return Object.fromEntries(
      Object.keys(x)
        .sort()
        .filter((k) => x[k] !== undefined)
        .map((k) => [k, canonical(x[k])]),
    );
  }
  return x;
}

/**
 * SHA-256 of exactly the data the verdict came from: the normalised issues (fields the engine
 * reads), the engine config, the change-impact decisions and the engine version.
 * Re-run TraceGuard on the same data and the hash matches.
 */
export function evidenceHash({ issues, config, decisions, engineVersion }) {
  const canonIssues = (issues || [])
    .map((i) => ({
      key: i.key,
      role: i.role,
      summary: i.summary,
      labels: [...(i.labels || [])].sort(),
      links: [...new Set(i.links || [])].sort(),
      statusCategory: i.statusCategory || null,
      safety: !!i.safety,
      severity: i.severity || null,
      specChangedAt: i.specChangedAt || null,
      labelResultAt: i.labelResultAt || null,
      resultChangedAt: i.resultChangedAt || null,
      verification: i.verification || null,
    }))
    .sort(byKey);
  const canonDecisions = Object.fromEntries(
    Object.entries(decisions || {})
      .sort(([a], [b]) => a.localeCompare(b, 'en', { numeric: true }))
      .map(([k, d]) => [k, { decision: d.decision, changeId: d.changeId, changeAt: d.changeAt, actorAccountId: d.actorAccountId, at: d.at }]),
  );
  const payload = canonical({ engineVersion, config: config || {}, decisions: canonDecisions, issues: canonIssues });
  return createHash('sha256').update(JSON.stringify(payload)).digest('hex');
}

export const evidenceTitle = (projectKey, release) => `TraceGuard evidence · ${projectKey} · ${release || 'current'}`;

const esc = (s) =>
  String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const lozenge = (text, colour) =>
  `<ac:structured-macro ac:name="status"><ac:parameter ac:name="colour">${colour}</ac:parameter><ac:parameter ac:name="title">${esc(text)}</ac:parameter></ac:structured-macro>`;

const SEV_COLOUR = { high: 'Red', medium: 'Yellow', low: 'Grey' };
const RESULT_COLOUR = { passed: 'Green', failed: 'Red', 'not-run': 'Grey' };
const RISK_COLOUR = { controlled: 'Green', unverified: 'Yellow', unmitigated: 'Red', accepted: 'Blue' };
const when = (t) => (t ? new Date(t).toISOString().replace('T', ' ').slice(0, 16) + ' UTC' : '-');

/** Render the audit evidence pack as Confluence storage-format XHTML. */
export function evidenceHtml({ projectKey, release, report, base, generatedBy, generatedAt, hash, decisions }) {
  const s = report.summary;
  const link = (k) => (base ? `<a href="${esc(base)}/browse/${esc(k)}">${esc(k)}</a>` : esc(k));
  const generated = when(generatedAt || Date.now());

  const verdict = s.auditReady ? lozenge('AUDIT READY', 'Green') : lozenge(`NOT AUDIT READY: ${s.bySeverity.high} HIGH GAPS`, 'Red');

  const matrixRows = report.matrix
    .map(
      (m) => `<tr><td>${link(m.key)}</td><td>${esc(m.summary)}${m.safety ? ' ' + lozenge('safety', 'Purple') : ''}</td>
<td>${m.tests.length ? m.tests.map((t) => `${link(t.key)} ${lozenge(t.result, RESULT_COLOUR[t.result])}${t.verification?.build ? ` build ${esc(t.verification.build)}` : ''}`).join('<br/>') : lozenge('no test', 'Red')}</td>
<td>${m.risks.map((r) => link(r.key)).join(', ') || '-'}</td>
<td>${m.verified ? lozenge('verified', 'Green') : lozenge(`${m.gapCount} gap(s)`, 'Red')}</td></tr>`,
    )
    .join('\n');

  const riskRows = report.risks
    .map(
      (r) => `<tr><td>${link(r.key)}</td><td>${esc(r.summary)}</td><td>${esc(r.severity || '-')}</td><td>${r.controls.map(link).join(', ') || '-'}</td><td>${lozenge(r.state, RISK_COLOUR[r.state] || 'Grey')}</td></tr>`,
    )
    .join('\n');

  const gapRows = report.gaps.length
    ? report.gaps
        .map(
          (g) => `<tr><td>${lozenge(g.severity, SEV_COLOUR[g.severity])}${g.safety ? ' ' + lozenge('safety', 'Purple') : ''}</td><td>${link(g.issueKey)}</td><td><strong>${esc(g.title)}</strong><br/>${esc(g.detail)}</td><td>${esc(g.clause)}</td></tr>`,
        )
        .join('\n')
    : '<tr><td colspan="4">No gaps found.</td></tr>';

  const decisionRows = Object.entries(decisions || {})
    .sort(([a], [b]) => a.localeCompare(b, 'en', { numeric: true }))
    .map(
      ([k, d]) => `<tr><td>${link(k)}</td><td>${esc(when(d.changeAt))}</td><td>${lozenge(d.decision, d.decision === 'editorial' ? 'Blue' : 'Yellow')}</td><td>${esc(d.rationale)}${(d.affectedTests || []).length ? `<br/>Re-run: ${d.affectedTests.map(link).join(', ')}` : ''}</td><td>${esc(d.actorName)}</td><td>${esc(when(d.at))}</td></tr>`,
    )
    .join('\n');

  const verRows = report.matrix
    .flatMap((m) => m.tests)
    .filter((t) => t.verification)
    .filter((t, i, a) => a.findIndex((x) => x.key === t.key) === i)
    .sort((a, b) => a.key.localeCompare(b.key, 'en', { numeric: true }))
    .map(
      (t) => `<tr><td>${link(t.key)}</td><td>${lozenge(t.verification.result, t.verification.result === 'pass' ? 'Green' : 'Red')}</td><td>${esc(t.verification.build || '-')}</td><td>${esc(t.verification.testerName || t.verification.tester || '-')}</td><td>${esc(when(t.verification.recordedAt))}</td></tr>`,
    )
    .join('\n');

  const accepted = report.risks.filter((r) => r.state === 'accepted');
  const acceptedRows = accepted.map((r) => `<tr><td>${link(r.key)}</td><td>${esc(r.summary)}</td><td>${esc(r.severity || '-')}</td></tr>`).join('\n');

  return `
<ac:structured-macro ac:name="info"><ac:rich-text-body><p>Generated by <strong>TraceGuard</strong> from live Jira data in project <strong>${esc(projectKey)}</strong>. This page is a generated record and is updated in place for each publish, so its page history is the audit trail for this release.</p></ac:rich-text-body></ac:structured-macro>
${s.truncated ? '<ac:structured-macro ac:name="warning"><ac:rich-text-body><p>Analysed only the first 2,000 trace items of this project. The verdict does not cover the rest.</p></ac:rich-text-body></ac:structured-macro>' : ''}
<h2>Provenance</h2>
<table><tbody>
<tr><th>Generated</th><td>${esc(generated)}</td></tr>
<tr><th>Generated by</th><td>${esc(generatedBy?.displayName || 'unknown')}${generatedBy?.accountId ? ` (account ID ${esc(generatedBy.accountId)})` : ''}</td></tr>
<tr><th>Engine version</th><td>TraceGuard gap engine ${esc(s.engineVersion || '')}</td></tr>
<tr><th>Input hash (SHA-256)</th><td><code>${esc(hash || '')}</code></td></tr>
</tbody></table>
<p>The hash covers the normalised Jira input (trace items, labels, links, change and result times, verification records), the engine configuration and the change-impact decisions. Re-run TraceGuard on the same data and the hash and verdict match.</p>
<h2>1. Verdict${release ? ` for ${esc(release)}` : ''}</h2>
<p>${verdict}</p>
<table><tbody>
<tr><th>Requirements verified</th><td>${s.verifiedRequirements} of ${s.requirements} (${s.coverage}%)</td></tr>
<tr><th>Risks with verified controls</th><td>${s.controlledRisks} of ${s.risks - (s.acceptedRisks || 0)} needing control (${s.riskCoverage}%)${s.acceptedRisks ? `; ${s.acceptedRisks} accepted` : ''}</td></tr>
<tr><th>Open gaps</th><td>${s.gapCount} (high ${s.bySeverity.high}, medium ${s.bySeverity.medium}, low ${s.bySeverity.low})</td></tr>
<tr><th>Tests in scope</th><td>${s.tests}</td></tr>
</tbody></table>
<h2>2. Gaps to close before release</h2>
<table><tbody><tr><th>Severity</th><th>Item</th><th>Finding</th><th>Standard reference</th></tr>
${gapRows}
</tbody></table>
<h2>3. Requirements traceability matrix</h2>
<table><tbody><tr><th>Requirement</th><th>Summary</th><th>Verification</th><th>Risks</th><th>Status</th></tr>
${matrixRows}
</tbody></table>
<h2>4. Risk control traceability (ISO 14971)</h2>
<table><tbody><tr><th>Risk</th><th>Hazardous situation</th><th>Severity</th><th>Controls</th><th>State</th></tr>
${riskRows}
</tbody></table>
<h2>5. Accepted risks</h2>
${accepted.length ? `<p>These risks carry the label risk-acceptable and have no risk control. The rationale for accepting each one must be recorded in the risk management file (ISO 14971 clause 6).</p>
<table><tbody><tr><th>Risk</th><th>Hazardous situation</th><th>Severity</th></tr>
${acceptedRows}
</tbody></table>` : '<p>No risks are marked as acceptable.</p>'}
<h2>6. Change-impact decisions</h2>
${decisionRows ? `<p>Each decision was proposed in the TraceGuard Auditor, checked by TraceGuard's guardrail (numbers, units, limits, obligation words, negations and conditions force "substantive") and confirmed by the named person.</p>
<table><tbody><tr><th>Requirement</th><th>Change time</th><th>Decision</th><th>Rationale</th><th>Confirmed by</th><th>When</th></tr>
${decisionRows}
</tbody></table>` : '<p>No change-impact decisions recorded.</p>'}
<h2>7. Verification records</h2>
${verRows ? `<table><tbody><tr><th>Test</th><th>Result</th><th>Build</th><th>Recorded by</th><th>Date</th></tr>
${verRows}
</tbody></table>` : '<p>No structured verification records yet. Results recorded only as labels have no tester or build.</p>'}
<h2>8. Sign-off</h2>
<p>Sign in your QMS's approved electronic-signature system. This page is a generated record.</p>
<table><tbody><tr><th>Role</th><th>Name</th><th>Date</th><th>Signature</th></tr>
<tr><td>QA / Regulatory lead</td><td></td><td></td><td></td></tr>
<tr><td>Software lead</td><td></td><td></td><td></td></tr>
<tr><td>Risk manager</td><td></td><td></td><td></td></tr>
</tbody></table>`;
}

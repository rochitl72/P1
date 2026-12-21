import Resolver from '@forge/resolver';
import { analyse, GAP_TYPES, DEFAULT_CONFIG, ENGINE_VERSION, testResult, resultTime } from './lib/gaps';
import {
  fetchTraceIssues,
  fetchAllChangelog,
  getIssue,
  getIssueTypes,
  pickIssueType,
  createIssue,
  linkIssues,
  addComment,
  setLabels,
  setIssueProperty,
  currentUser,
  siteUrl,
  roleOf,
  normaliseIssue,
  adfToText,
  jira,
} from './lib/jira';
import { SPEC_FIELDS, VERIFICATION_PROPERTY } from './lib/normalise';
import { findSpace, createEvidenceSpace, upsertPage, setPageProperty, evidenceHtml, evidenceHash, evidenceTitle } from './lib/confluence';
import { combineGuards } from './lib/impact';
import { getDecisions, saveDecision, clearDecisions } from './lib/impactStore';
import { getSettings, saveSettings, clearSettings } from './lib/settings';
import { seedProject, seedIssues, seedLinks, seedStale, clearSeedRefs } from './lib/seed';
import { PROJECT } from './lib/seedData';
import { recordSnapshot, seedDemoHistory, clearHistory, getTrackedProjects, trackProject, untrackProject } from './lib/history';
import { route } from '@forge/api';
import { kvs } from '@forge/kvs';

/* ------------------------------------------------------------------ */
/* helpers                                                             */
/* ------------------------------------------------------------------ */

const ISSUE_KEY = /^[A-Z][A-Z0-9_]+-\d+$/;

function ctxOf(payload) {
  return payload?.context?.jira || {};
}

function projectFrom(payload) {
  const explicit = (payload?.projectKey || '').toString().trim().toUpperCase();
  if (explicit) return explicit;
  const c = ctxOf(payload);
  if (c.projectKey) return c.projectKey;
  if (typeof c.issueKey === 'string' && ISSUE_KEY.test(c.issueKey)) return c.issueKey.split('-')[0];
  return null;
}

function needProject() {
  return {
    error: 'NO_PROJECT',
    message:
      'Tell me which Jira project to check, for example "IPUMP". I could not work it out from where you are chatting.',
  };
}

const normaliseKey = (k) => (k || '').toString().trim().toUpperCase();

/**
 * Run the gap engine on a project. Returns the report plus exactly the inputs it came from,
 * so the evidence hash covers the same data as the verdict.
 */
async function runAnalysis(projectKey, { asApp = false } = {}) {
  const [{ issues, truncated }, decisions] = await Promise.all([
    fetchTraceIssues(projectKey, DEFAULT_CONFIG, { asApp }),
    getDecisions(projectKey),
  ]);
  const report = analyse(issues, DEFAULT_CONFIG, { impactDecisions: decisions, truncated });
  return { report, issues, decisions, truncated };
}

function compactReport(projectKey, report, base, limit = 40) {
  return {
    projectKey,
    summary: report.summary,
    truncatedWarning: report.summary.truncated ? 'Analysed only the first 2,000 trace items in this project.' : undefined,
    gaps: report.gaps.slice(0, limit).map((g) => ({
      severity: g.severity,
      safetyCritical: g.safety || undefined,
      type: g.type,
      issue: g.issueKey,
      relatedIssue: g.relatedKey,
      finding: g.detail,
      standard: g.clause,
      link: base ? `${base}/browse/${g.issueKey}` : undefined,
    })),
    moreGapsNotListed: report.gaps.length > limit ? report.gaps.length - limit : undefined,
    hint:
      report.summary.requirements === 0
        ? 'No issues labelled requirement / test / risk were found. TraceGuard reads the labels "requirement", "test" and "risk"; add them to issues, or seed the demo from the TraceGuard admin page.'
        : undefined,
  };
}

/* ------------------------------------------------------------------ */
/* Rovo actions                                                        */
/* ------------------------------------------------------------------ */

export async function getAuditReadiness(payload) {
  const projectKey = projectFrom(payload);
  if (!projectKey) return needProject();
  const [{ report }, base] = await Promise.all([runAnalysis(projectKey), siteUrl()]);
  const filter = (payload?.gapType || '').toString().toUpperCase();
  if (filter && GAP_TYPES[filter]) report.gaps = report.gaps.filter((g) => g.type === filter);
  return compactReport(projectKey, report, base);
}

export async function getRequirementTrace(payload) {
  const key = (payload?.issueKey || ctxOf(payload).issueKey || '').toString().trim().toUpperCase();
  if (!ISSUE_KEY.test(key)) return { error: 'NO_ISSUE', message: 'Which issue should I trace? Give me a key like IPUMP-12.' };
  const issue = await getIssue(key);
  const projectKey = issue.fields.project.key;
  const { report } = await runAnalysis(projectKey);
  const role = roleOf(issue.fields.labels || []);
  const gaps = report.gaps.filter((g) => g.issueKey === key || g.relatedKey === key);
  const row =
    report.matrix.find((m) => m.key === key) ||
    report.risks.find((r) => r.key === key) || { key, summary: issue.fields.summary };
  return { issue: key, role: role || 'unclassified', trace: row, gaps, projectSummary: report.summary };
}

export async function createMissingTest(payload) {
  const reqKey = (payload?.requirementKey || '').toString().trim().toUpperCase();
  const summary = (payload?.testSummary || '').toString().trim();
  if (!ISSUE_KEY.test(reqKey)) return { error: 'BAD_INPUT', message: 'requirementKey must be an issue key like IPUMP-12.' };
  if (!summary) return { error: 'BAD_INPUT', message: 'Give the new test a short summary.' };

  const req = await getIssue(reqKey);
  if (roleOf(req.fields.labels || []) !== 'requirement') {
    return { error: 'NOT_A_REQUIREMENT', message: `${reqKey} is not labelled "requirement", so I did not create a test for it.` };
  }
  const projectKey = req.fields.project.key;
  const { issueTypes } = await getIssueTypes(projectKey);
  const typeId = pickIssueType(issueTypes, ['Test', 'Task']);
  const steps = (payload?.testSteps || '').toString().trim();
  const created = await createIssue({
    projectKey,
    issueTypeId: typeId,
    summary: summary.slice(0, 240),
    description: [
      `Verification test for ${reqKey}: ${req.fields.summary}`,
      steps || 'Test steps: to be written by the test engineer.',
      'Created by TraceGuard after user confirmation in Rovo.',
    ],
    labels: ['test'],
  });
  await linkIssues(created.key, reqKey);
  const base = await siteUrl();
  return {
    created: created.key,
    linkedTo: reqKey,
    url: base ? `${base}/browse/${created.key}` : undefined,
    note: 'The test is linked but has not been run. Until a passing result is recorded, the requirement stays unverified (a high "test not run" gap). Record the result with the build it ran on.',
  };
}

export async function linkRiskControl(payload) {
  const riskKey = (payload?.riskKey || '').toString().trim().toUpperCase();
  const reqKey = (payload?.requirementKey || '').toString().trim().toUpperCase();
  if (!ISSUE_KEY.test(riskKey) || !ISSUE_KEY.test(reqKey)) {
    return { error: 'BAD_INPUT', message: 'Give both riskKey and requirementKey as issue keys.' };
  }
  const [risk, req] = await Promise.all([getIssue(riskKey), getIssue(reqKey)]);
  if (roleOf(risk.fields.labels || []) !== 'risk') return { error: 'NOT_A_RISK', message: `${riskKey} is not labelled "risk".` };
  if (roleOf(req.fields.labels || []) !== 'requirement') return { error: 'NOT_A_REQUIREMENT', message: `${reqKey} is not labelled "requirement".` };
  const me = await currentUser();
  await linkIssues(riskKey, reqKey);
  await addComment(riskKey, `TraceGuard: ${reqKey} recorded as a risk control measure for this hazard by ${me.displayName} (confirmed in Rovo).`);
  return { linked: true, riskKey, requirementKey: reqKey, confirmedBy: me.displayName };
}

export async function recordTestResult(payload) {
  const key = normaliseKey(payload?.testKey);
  const result = (payload?.result || '').toString().trim().toLowerCase();
  const build = (payload?.build || '').toString().trim().slice(0, 64);
  if (!ISSUE_KEY.test(key) || !['pass', 'fail'].includes(result)) {
    return { error: 'BAD_INPUT', message: 'Give testKey and result ("pass" or "fail").' };
  }
  const t = await getIssue(key);
  if (roleOf(t.fields.labels || []) !== 'test') return { error: 'NOT_A_TEST', message: `${key} is not labelled "test".` };
  const me = await currentUser();
  const note = (payload?.note || '').toString().trim().slice(0, 500);
  const recordedAt = new Date().toISOString();
  // Structured verification record (who, which build, when), indexed for JQL as tgResult / tgBuild / tgTester / tgRecordedAt.
  const record = { result, build: build || null, note: note || null, tester: me.accountId, testerName: me.displayName, recordedAt, source: 'traceguard-rovo' };
  await setIssueProperty(key, VERIFICATION_PROPERTY, record);
  // Keep the labels in step for teams and filters that use them.
  const add = result === 'pass' ? 'result-pass' : 'result-fail';
  const remove = result === 'pass' ? 'result-fail' : 'result-pass';
  // A re-run with the same result must still count as fresh evidence. Jira writes no changelog entry
  // when a label is already there, so take it off first.
  if ((t.fields.labels || []).includes(add)) {
    await jira(route`/rest/api/3/issue/${key}`, { method: 'PUT', body: { update: { labels: [{ remove: add }] } } });
  }
  await jira(route`/rest/api/3/issue/${key}`, {
    method: 'PUT',
    body: { update: { labels: [{ remove }, { add }] } },
  });
  await addComment(
    key,
    `TraceGuard: recorded as ${result.toUpperCase()}${build ? ` on build ${build}` : ''} by ${me.displayName} (confirmed in Rovo).${note ? ' Note: ' + note : ''}`,
  );
  if (result === 'pass') {
    // A fresh passing result clears the live-guard flag on the requirements this test verifies.
    const linked = (t.fields.issuelinks || []).map((l) => (l.outwardIssue || l.inwardIssue)?.key).filter(Boolean);
    await Promise.all(linked.map((k) => setLabels(k, [], ['needs-reverification']).catch(() => null)));
  }
  return { testKey: key, result, build: build || null, recordedBy: me.displayName, recordedAt, hint: build ? undefined : 'No build was given. Ask which build or version the test ran on next time.' };
}

export async function publishEvidencePage(payload) {
  const projectKey = projectFrom(payload);
  if (!projectKey) return needProject();
  const release = (payload?.release || '').toString().trim().slice(0, 60);
  const settings = await getSettings(projectKey);
  let space;
  try {
    space = await findSpace(normaliseKey(payload?.spaceKey) || undefined, projectKey, settings.evidenceSpaceKey);
  } catch (e) {
    if (e.code === 'NO_EVIDENCE_SPACE') return { error: 'NO_EVIDENCE_SPACE', message: e.message };
    throw e;
  }
  const [{ report, issues, decisions }, base, me] = await Promise.all([runAnalysis(projectKey), siteUrl(), currentUser()]);
  const generatedAt = new Date().toISOString();
  const hash = evidenceHash({ issues, config: DEFAULT_CONFIG, decisions, engineVersion: ENGINE_VERSION });
  const title = evidenceTitle(projectKey, release);
  const s = report.summary;
  const html = evidenceHtml({ projectKey, release, report, base, generatedBy: me, generatedAt, hash, decisions });
  const message = `Coverage ${s.coverage}% · ${s.bySeverity.high} high gaps · generated by ${me.displayName}`;
  const { page, version, created } = await upsertPage({ spaceId: space.id, title, html, message });
  await setPageProperty(page.id, 'traceguard-provenance', {
    hash,
    engineVersion: ENGINE_VERSION,
    generatedAt,
    generatedBy: me.accountId,
    summary: { coverage: s.coverage, high: s.bySeverity.high, gaps: s.gapCount, auditReady: s.auditReady },
  });
  const wikiBase = base ? base.replace(/\/$/, '') + '/wiki' : '';
  return {
    pageId: page.id,
    title,
    space: space.key,
    version,
    created,
    hash,
    url: page._links?.webui && wikiBase ? wikiBase + page._links.webui : undefined,
    summary: s,
    note: created ? 'Created the evidence page for this release.' : `Added version ${version} to the existing evidence page; its page history is the audit trail.`,
  };
}

/* ------------------------------------------------------------------ */
/* Change-impact review (AI judges, code limits, a named human signs)  */
/* ------------------------------------------------------------------ */

const SPEC_LABEL = (f) => (f === 'summary' ? 'summary' : f === 'description' ? 'description' : 'acceptance criteria');

async function linkedTestsWithSteps(key) {
  const jql = `issue in linkedIssues("${key}") AND labels = "test" ORDER BY key ASC`;
  const d = await jira(
    route`/rest/api/3/search/jql?jql=${jql}&fields=${'summary,description,labels,status,created,updated'}&properties=${VERIFICATION_PROPERTY}&expand=changelog&maxResults=${50}`,
  );
  return (d.issues || []).map((raw) => {
    const n = normaliseIssue(raw, DEFAULT_CONFIG);
    return {
      key: raw.key,
      summary: raw.fields.summary,
      steps: adfToText(raw.fields.description).slice(0, 2000),
      result: testResult(n, DEFAULT_CONFIG),
      resultAt: resultTime(n, DEFAULT_CONFIG),
      verification: n.verification,
    };
  });
}

/** The latest edit to what a requirement says, with the guardrail's verdict on it. */
async function latestSpecEdit(key) {
  const histories = await fetchAllChangelog(key);
  const specEdits = histories
    .filter((h) => (h.items || []).some((i) => SPEC_FIELDS.has(i.field)))
    .sort((a, b) => Date.parse(a.created) - Date.parse(b.created));
  const last = specEdits.at(-1);
  if (!last) return null;
  const edits = last.items
    .filter((i) => SPEC_FIELDS.has(i.field))
    .map((i) => ({ field: SPEC_LABEL(i.field), before: (i.fromString ?? '').slice(0, 3000), after: (i.toString ?? '').slice(0, 3000) }));
  return { id: String(last.id), created: last.created, author: last.author?.displayName || null, edits, guardrail: combineGuards(edits), editCount: specEdits.length };
}

export async function getChangeImpact(payload) {
  const key = normaliseKey(payload?.issueKey || payload?.requirementKey || ctxOf(payload).issueKey);
  if (!ISSUE_KEY.test(key)) return { error: 'NO_ISSUE', message: 'Which requirement changed? Give me a key like IPUMP-1.' };
  const issue = await getIssue(key, 'summary,description,labels,issuelinks,project');
  if (roleOf(issue.fields.labels || []) !== 'requirement') {
    return { error: 'NOT_A_REQUIREMENT', message: `${key} is not labelled "requirement", so there is no change to review.` };
  }
  const projectKey = issue.fields.project.key;
  const last = await latestSpecEdit(key);
  if (!last) {
    return { issue: key, changed: false, message: `${key} has not been edited since it was created, so there is no change to review.` };
  }
  const [{ report }, tests] = await Promise.all([runAnalysis(projectKey), linkedTestsWithSteps(key)]);
  const row = report.matrix.find((m) => m.key === key);
  const decisions = await getDecisions(projectKey);
  const current = decisions[key] || null;
  return {
    issue: key,
    summary: issue.fields.summary,
    description: adfToText(issue.fields.description).slice(0, 3000),
    changed: true,
    changeId: last.id,
    changedAt: last.created,
    changedBy: last.author,
    edits: last.edits,
    guardrail: {
      mustBeSubstantive: last.guardrail.mustBeSubstantive,
      trivial: last.guardrail.trivial,
      reasons: last.guardrail.reasons,
      allowedDecisions: last.guardrail.allowedDecisions,
    },
    linkedTests: tests,
    affectedRisks: (row?.risks || []).map((r) => ({ key: r.key, summary: r.summary, severity: r.severity })),
    currentDecision: current
      ? { decision: current.decision, rationale: current.rationale, by: current.actorName, at: current.at, coversThisChange: current.changeId === last.id }
      : null,
    gaps: report.gaps.filter((g) => g.issueKey === key).map((g) => ({ type: g.type, severity: g.severity, finding: g.detail, standard: g.clause })),
    instructions:
      'Compare the new text with each linked test\'s steps. If allowedDecisions excludes "editorial", the decision must be substantive. ' +
      'When unsure, treat it as substantive. A named person must confirm before record-impact-decision is called with this changeId.',
  };
}

export async function recordImpactDecision(payload) {
  const reqKey = normaliseKey(payload?.requirementKey);
  const decision = (payload?.decision || '').toString().trim().toLowerCase();
  const rationale = (payload?.rationale || '').toString().trim().slice(0, 1000);
  if (!ISSUE_KEY.test(reqKey)) return { error: 'BAD_INPUT', message: 'requirementKey must be an issue key like IPUMP-1.' };
  if (!['editorial', 'substantive'].includes(decision)) return { error: 'BAD_INPUT', message: 'decision must be "editorial" or "substantive".' };
  if (rationale.length < 20) return { error: 'BAD_INPUT', message: 'Give a rationale of at least one sentence (20 characters or more).' };
  // Never trust the model's copy of the change: recompute it server-side.
  const impact = await getChangeImpact({ issueKey: reqKey });
  if (impact.error) return impact;
  if (impact.changed === false) return { error: 'NO_CHANGE', message: impact.message };
  if (payload?.changeId && String(payload.changeId).trim() !== String(impact.changeId)) {
    return {
      error: 'STALE_REVIEW',
      message: `${reqKey} changed again after this review (latest change ${impact.changeId}). Review the latest change with get-change-impact first.`,
    };
  }
  if (decision === 'editorial' && impact.guardrail.mustBeSubstantive) {
    return {
      error: 'GUARDRAIL_REFUSED',
      message: `TraceGuard will not record this edit as editorial. Its guardrail found changes that always need re-verification. Record it as substantive and re-run the linked tests.`,
      reasons: impact.guardrail.reasons,
    };
  }
  const me = await currentUser();
  const projectKey = reqKey.split('-')[0];
  const linkedKeys = new Set(impact.linkedTests.map((t) => t.key));
  const affectedTests = (payload?.affectedTests || '')
    .toString()
    .split(/[\s,;]+/)
    .map((x) => x.trim().toUpperCase())
    .filter((x) => ISSUE_KEY.test(x));
  const record = {
    decision,
    rationale,
    affectedTests: decision === 'substantive' && !affectedTests.length ? [...linkedKeys] : affectedTests,
    changeId: impact.changeId,
    changeAt: impact.changedAt,
    actorAccountId: me.accountId,
    actorName: me.displayName,
    at: new Date().toISOString(),
    guardrailReasons: impact.guardrail.reasons,
  };
  await saveDecision(projectKey, reqKey, record);
  if (decision === 'editorial') await setLabels(reqKey, [], ['needs-reverification']);
  await addComment(
    reqKey,
    decision === 'editorial'
      ? `TraceGuard change-impact decision: EDITORIAL, no re-verification needed. Rationale: ${rationale} Confirmed by ${me.displayName} in Rovo (change ${impact.changeId}).`
      : `TraceGuard change-impact decision: SUBSTANTIVE. Re-run: ${record.affectedTests.join(', ') || 'the linked tests'}. Rationale: ${rationale} Confirmed by ${me.displayName} in Rovo (change ${impact.changeId}). The evidence stays stale until a new passing result is recorded.`,
  );
  return { recorded: true, requirementKey: reqKey, ...record, accountable: `${me.displayName} is recorded as the person accountable for this decision.` };
}

/* ------------------------------------------------------------------ */
/* UI resolver (project page, issue panel, admin page)                 */
/* ------------------------------------------------------------------ */

const resolver = new Resolver();

resolver.define('getMatrix', async ({ payload, context }) => {
  const projectKey = payload?.projectKey || context?.extension?.project?.key;
  if (!projectKey) return { error: 'No project in context.' };
  const [{ report }, base] = await Promise.all([runAnalysis(projectKey), siteUrl()]);
  const [history] = await Promise.all([recordSnapshot(projectKey, report.summary), trackProject(projectKey)]);
  return { projectKey, base, history, ...report };
});

resolver.define('getIssueTrace', async ({ context }) => {
  const key = context?.extension?.issue?.key;
  const projectKey = context?.extension?.project?.key || key?.split('-')[0];
  if (!key) return { error: 'No issue in context.' };
  const { report } = await runAnalysis(projectKey);
  const gaps = report.gaps.filter((g) => g.issueKey === key || g.relatedKey === key);
  const row = report.matrix.find((m) => m.key === key);
  const risk = report.risks.find((r) => r.key === key);
  return { key, row, risk, gaps, summary: report.summary };
});

resolver.define('publishEvidence', async ({ payload, context }) => {
  const projectKey = payload?.projectKey || context?.extension?.project?.key;
  return publishEvidencePage({ projectKey, spaceKey: payload?.spaceKey, release: payload?.release });
});

resolver.define('getSettings', async ({ payload }) => {
  const projectKey = normaliseKey(payload?.projectKey);
  if (!projectKey) return {};
  return { projectKey, ...(await getSettings(projectKey)) };
});

resolver.define('saveSettings', async ({ payload }) => {
  const projectKey = normaliseKey(payload?.projectKey);
  const evidenceSpaceKey = normaliseKey(payload?.evidenceSpaceKey);
  if (!projectKey) throw new Error('Enter a project key first.');
  if (evidenceSpaceKey && !/^[A-Z0-9]+$/.test(evidenceSpaceKey)) throw new Error('A Confluence space key has letters and numbers only.');
  const saved = await saveSettings(projectKey, { evidenceSpaceKey: evidenceSpaceKey || null });
  return { projectKey, ...saved, message: evidenceSpaceKey ? `Evidence for ${projectKey} will be published in space ${evidenceSpaceKey}.` : `Cleared the evidence space for ${projectKey}.` };
});

resolver.define('createEvidenceSpace', async ({ payload }) => {
  const projectKey = normaliseKey(payload?.projectKey);
  if (!projectKey) throw new Error('Enter a project key first.');
  const key = normaliseKey(payload?.spaceKey) || projectKey;
  const { space, created } = await createEvidenceSpace(key, projectKey);
  await saveSettings(projectKey, { evidenceSpaceKey: space.key });
  return { spaceKey: space.key, created, message: `${created ? 'Created' : 'Using existing'} Confluence space ${space.key} for ${projectKey} evidence.` };
});

resolver.define('resetDemo', async ({ payload }) => {
  const projectKey = (payload?.projectKey || PROJECT.key).toUpperCase();
  const p = await jira(route`/rest/api/3/project/${projectKey}`);
  if (!String(p.description || '').includes('Demo project for TraceGuard')) {
    throw new Error(`${projectKey} is not a TraceGuard demo project, so I will not delete anything from it.`);
  }
  let deleted = 0;
  try {
    await deleteDemoIssues(projectKey, () => deleted++);
  } catch (e) {
    if (e.status !== 403) throw e;
    // The permission scheme does not let this user delete issues. Admins can still
    // delete the whole demo project; Load demo data then recreates it from scratch.
    await jira(route`/rest/api/3/project/${projectKey}?enableUndo=${'false'}`, { method: 'DELETE' });
    await clearProjectState(projectKey);
    return {
      deleted,
      projectDeleted: true,
      message: `Removed the demo project ${projectKey}. Click Load demo data to rebuild it.`,
    };
  }
  await clearProjectState(projectKey);
  return { deleted, message: `Deleted ${deleted} demo issues and cleared TraceGuard's stored history and decisions for ${projectKey}.` };
});

async function clearProjectState(projectKey) {
  await Promise.all([
    clearHistory(projectKey),
    clearSeedRefs(projectKey),
    clearDecisions(projectKey),
    clearSettings(projectKey),
    untrackProject(projectKey),
  ]);
}

async function deleteDemoIssues(projectKey, onDelete) {
  for (let round = 0; round < 4; round++) {
    const jql = `project = "${projectKey}" ORDER BY key ASC`;
    const d = await jira(route`/rest/api/3/search/jql?jql=${jql}&fields=${'summary'}&maxResults=${100}`);
    const keys = (d.issues || []).map((i) => i.key);
    if (!keys.length) break;
    for (let i = 0; i < keys.length; i += 10) {
      await Promise.all(keys.slice(i, i + 10).map((k) => jira(route`/rest/api/3/issue/${k}?deleteSubtasks=true`, { method: 'DELETE' }).then(onDelete)));
    }
  }
}

resolver.define('seedStep', async ({ payload }) => {
  const projectKey = (payload?.projectKey || PROJECT.key).toUpperCase();
  switch (payload?.step) {
    case 'project':
      return seedProject({ projectKey });
    case 'issues':
      return seedIssues({ projectKey });
    case 'links':
      return seedLinks({ projectKey });
    case 'stale':
      return seedStale({ projectKey });
    case 'space': {
      try {
        const { space, created } = await createEvidenceSpace(projectKey, projectKey);
        await saveSettings(projectKey, { evidenceSpaceKey: space.key });
        return { message: `${created ? 'Created' : 'Using'} Confluence space ${space.key} for evidence pages.` };
      } catch (e) {
        return { warning: true, message: `Could not create a Confluence space ${projectKey}: ${e.message}` };
      }
    }
    case 'history': {
      const n = await seedDemoHistory(projectKey);
      return { message: `Added ${n} days of sample coverage history for the trend chart.` };
    }
    default:
      throw new Error('Unknown seed step');
  }
});

/* ------------------------------------------------------------------ */
/* Live guard: runs when a Jira issue is updated (event, no polling)    */
/* ------------------------------------------------------------------ */

const GUARD_WINDOW_MS = 120000;
async function claimGuard(key) {
  const claimKey = `guard-claim:${key}`;
  const prev = await kvs.get(claimKey);
  if (prev && Date.now() - prev.at < GUARD_WINDOW_MS) return false;
  const token = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  await kvs.set(claimKey, { token, at: Date.now() });
  await new Promise((r) => setTimeout(r, 1500));
  const now = await kvs.get(claimKey);
  return now?.token === token;
}

export async function reqGuard(event, context) {
  // The app is installed in Jira and in Confluence, and each installation receives this Jira event.
  // Only the Jira installation acts, so the requirement gets one comment.
  const installContext = context?.installContext || '';
  if (installContext && !installContext.includes(':jira:')) return;
  // Product triggers have no user: every call here runs as the app, explicitly.
  const items = event?.changelog?.items || [];
  if (!items.some((i) => SPEC_FIELDS.has(i.field))) return;
  const key = event?.issue?.key;
  if (!key) return;
  const asApp = true;
  const issue = await getIssue(key, 'labels', { asApp });
  const labels = issue.fields.labels || [];
  if (roleOf(labels) !== 'requirement' || labels.includes('needs-reverification')) return;
  // Jira can deliver the same edit more than once, and the deliveries run in parallel.
  // Claim the issue for two minutes; when two runs claim at once, the last writer wins.
  if (!(await claimGuard(key))) return;
  const jql = `issue in linkedIssues("${key}") AND labels = "test"`;
  const d = await jira(
    route`/rest/api/3/search/jql?jql=${jql}&fields=${'labels,status,created,updated'}&properties=${VERIFICATION_PROPERTY}&expand=changelog&maxResults=${50}`,
    { asApp },
  );
  const passed = (d.issues || []).filter((t) => testResult(normaliseIssue(t, DEFAULT_CONFIG), DEFAULT_CONFIG) === 'passed');
  if (!passed.length) return;
  await setLabels(key, ['needs-reverification'], [], { asApp });
  await addComment(
    key,
    `TraceGuard live guard: this requirement was edited after ${passed.map((t) => t.key).join(', ')} passed. ` +
      `Re-run the test and record the result to clear this flag; until then it counts as stale evidence in the audit. ` +
      `If the edit did not change behaviour, ask TraceGuard Auditor: "Review the change to ${key}".`,
    { asApp },
  );
}

/* ------------------------------------------------------------------ */
/* Daily snapshot: real coverage history at zero Rovo credits          */
/* ------------------------------------------------------------------ */

export async function dailySnapshot() {
  // Scheduled triggers have no user, so the analysis runs as the app.
  const projects = await getTrackedProjects();
  for (const projectKey of projects) {
    try {
      const { report } = await runAnalysis(projectKey, { asApp: true });
      await recordSnapshot(projectKey, report.summary, Date.now(), 'scheduled');
    } catch (e) {
      console.warn(`dailySnapshot: ${projectKey} skipped: ${e.message}`);
    }
  }
}

export const handler = resolver.getDefinitions();

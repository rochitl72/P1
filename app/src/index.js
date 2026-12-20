import Resolver from '@forge/resolver';
import { analyse, GAP_TYPES } from './lib/gaps';
import {
  fetchTraceIssues,
  getIssue,
  getIssueTypes,
  pickIssueType,
  createIssue,
  linkIssues,
  addComment,
  setLabels,
  siteUrl,
  roleOf,
  jira,
} from './lib/jira';
import { findSpace, createPage, evidenceHtml } from './lib/confluence';
import { seedProject, seedIssues, seedLinks, seedStale, clearSeedRefs } from './lib/seed';
import { PROJECT } from './lib/seedData';
import { getHistory, recordSnapshot, seedDemoHistory, clearHistory } from './lib/history';
import { route } from '@forge/api';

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

async function runAnalysis(projectKey) {
  const issues = await fetchTraceIssues(projectKey);
  return analyse(issues);
}

function compactReport(projectKey, report, base, limit = 40) {
  return {
    projectKey,
    summary: report.summary,
    gaps: report.gaps.slice(0, limit).map((g) => ({
      severity: g.severity,
      type: g.type,
      issue: g.issueKey,
      relatedIssue: g.relatedKey,
      finding: g.detail,
      standard: g.clause,
      link: base ? `${base}/browse/${g.issueKey}` : undefined,
    })),
    truncated: report.gaps.length > limit,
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
  const [report, base] = await Promise.all([runAnalysis(projectKey), siteUrl()]);
  const filter = (payload?.gapType || '').toString().toUpperCase();
  if (filter && GAP_TYPES[filter]) report.gaps = report.gaps.filter((g) => g.type === filter);
  return compactReport(projectKey, report, base);
}

export async function getRequirementTrace(payload) {
  const key = (payload?.issueKey || ctxOf(payload).issueKey || '').toString().trim().toUpperCase();
  if (!ISSUE_KEY.test(key)) return { error: 'NO_ISSUE', message: 'Which issue should I trace? Give me a key like IPUMP-12.' };
  const issue = await getIssue(key);
  const projectKey = issue.fields.project.key;
  const report = await runAnalysis(projectKey);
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
    note: 'The test is linked but has not been run, so the requirement will show "test not run" until a result is recorded.',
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
  await linkIssues(riskKey, reqKey);
  await addComment(riskKey, `TraceGuard: ${reqKey} recorded as a risk control measure for this hazard (confirmed by the user in Rovo).`);
  return { linked: true, riskKey, requirementKey: reqKey };
}

export async function recordTestResult(payload) {
  const key = (payload?.testKey || '').toString().trim().toUpperCase();
  const result = (payload?.result || '').toString().trim().toLowerCase();
  if (!ISSUE_KEY.test(key) || !['pass', 'fail'].includes(result)) {
    return { error: 'BAD_INPUT', message: 'Give testKey and result ("pass" or "fail").' };
  }
  const t = await getIssue(key);
  if (roleOf(t.fields.labels || []) !== 'test') return { error: 'NOT_A_TEST', message: `${key} is not labelled "test".` };
  const add = result === 'pass' ? 'result-pass' : 'result-fail';
  const remove = result === 'pass' ? 'result-fail' : 'result-pass';
  // A re-run with the same result must still count as fresh evidence. Jira writes no changelog entry
  // when a label is already there, so take it off first; the gap engine dates results from the changelog.
  if ((t.fields.labels || []).includes(add)) {
    await jira(route`/rest/api/3/issue/${key}`, { method: 'PUT', body: { update: { labels: [{ remove: add }] } } });
  }
  await jira(route`/rest/api/3/issue/${key}`, {
    method: 'PUT',
    body: { update: { labels: [{ remove }, { add }] } },
  });
  const note = (payload?.note || '').toString().trim();
  await addComment(key, `TraceGuard: result recorded as ${result.toUpperCase()}.${note ? ' ' + note : ''}`);
  if (result === 'pass') {
    // A fresh passing result clears the live-guard flag on the requirements this test verifies.
    const linked = (t.fields.issuelinks || []).map((l) => (l.outwardIssue || l.inwardIssue)?.key).filter(Boolean);
    await Promise.all(linked.map((k) => setLabels(k, [], ['needs-reverification']).catch(() => null)));
  }
  return { testKey: key, result };
}

export async function publishEvidencePage(payload) {
  const projectKey = projectFrom(payload);
  if (!projectKey) return needProject();
  const release = (payload?.release || '').toString().trim();
  const [report, base, space] = await Promise.all([
    runAnalysis(projectKey),
    siteUrl(),
    findSpace((payload?.spaceKey || '').toString().trim() || undefined, projectKey),
  ]);
  const stamp = new Date().toISOString().replace('T', ' ').slice(0, 16);
  const title = `TraceGuard evidence: ${projectKey}${release ? ' ' + release : ''} (${stamp} UTC)`;
  const page = await createPage({ spaceId: space.id, title, html: evidenceHtml({ projectKey, release, report, base }) });
  const wikiBase = base ? base.replace(/\/$/, '') + '/wiki' : '';
  return {
    pageId: page.id,
    title,
    space: space.key,
    url: page._links?.webui && wikiBase ? wikiBase + page._links.webui : undefined,
    summary: report.summary,
  };
}

/* ------------------------------------------------------------------ */
/* UI resolver (project page, issue panel, admin page)                 */
/* ------------------------------------------------------------------ */

const resolver = new Resolver();

resolver.define('getMatrix', async ({ payload, context }) => {
  const projectKey = payload?.projectKey || context?.extension?.project?.key;
  if (!projectKey) return { error: 'No project in context.' };
  const [report, base] = await Promise.all([runAnalysis(projectKey), siteUrl()]);
  const history = await recordSnapshot(projectKey, report.summary);
  return { projectKey, base, history, ...report };
});

resolver.define('getIssueTrace', async ({ context }) => {
  const key = context?.extension?.issue?.key;
  const projectKey = context?.extension?.project?.key || key?.split('-')[0];
  if (!key) return { error: 'No issue in context.' };
  const report = await runAnalysis(projectKey);
  const gaps = report.gaps.filter((g) => g.issueKey === key || g.relatedKey === key);
  const row = report.matrix.find((m) => m.key === key);
  const risk = report.risks.find((r) => r.key === key);
  return { key, row, risk, gaps, summary: report.summary };
});

resolver.define('publishEvidence', async ({ payload, context }) => {
  const projectKey = payload?.projectKey || context?.extension?.project?.key;
  return publishEvidencePage({ projectKey, spaceKey: payload?.spaceKey, release: payload?.release });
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
    await clearHistory(projectKey);
    await clearSeedRefs(projectKey);
    return {
      deleted,
      projectDeleted: true,
      message: `Removed the demo project ${projectKey}. Click Load demo data to rebuild it.`,
    };
  }
  await clearHistory(projectKey);
  await clearSeedRefs(projectKey);
  return { deleted, message: `Deleted ${deleted} demo issues.` };
});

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

export async function reqGuard(event) {
  const items = event?.changelog?.items || [];
  if (!items.some((i) => i.field === 'summary' || i.field === 'description')) return;
  const key = event?.issue?.key;
  if (!key) return;
  const issue = await getIssue(key);
  const labels = issue.fields.labels || [];
  if (roleOf(labels) !== 'requirement' || labels.includes('needs-reverification')) return;
  const jql = `issue in linkedIssues("${key}") AND labels = "test"`;
  const d = await jira(route`/rest/api/3/search/jql?jql=${jql}&fields=${'labels,status'}&maxResults=${50}`);
  const passed = (d.issues || []).filter(
    (t) => (t.fields.labels || []).includes('result-pass') || t.fields.status?.statusCategory?.key === 'done',
  );
  if (!passed.length) return;
  await setLabels(key, ['needs-reverification']);
  await addComment(
    key,
    `TraceGuard live guard: this requirement was edited after ${passed.map((t) => t.key).join(', ')} passed. Re-run the test and record the result to clear this flag; until then it counts as stale evidence in the audit.`,
  );
}

export const handler = resolver.getDefinitions();

import { route } from '@forge/api';
import { jira, getIssueTypes, pickIssueType, adfText } from './jira';
import { PROJECT, REQUIREMENTS, TESTS, RISKS, STALE_EDITS } from './seedData';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * The seeder runs in small steps so each call stays well inside Forge's
 * function time limit. The UI calls the steps in order.
 */

export async function seedProject({ projectKey = PROJECT.key, projectName = PROJECT.name } = {}) {
  try {
    const p = await jira(route`/rest/api/3/project/${projectKey}`);
    return { projectKey: p.key, created: false, message: `Using existing project ${p.key}.` };
  } catch (e) {
    if (e.status !== 404) throw e;
  }
  const me = await jira(route`/rest/api/3/myself`);
  // Project names must be unique on a site, so a second demo project gets its key in the name.
  if (projectKey !== PROJECT.key && projectName === PROJECT.name) projectName = `${PROJECT.name} (${projectKey})`;
  const p = await jira(route`/rest/api/3/project`, {
    method: 'POST',
    body: {
      key: projectKey,
      name: projectName,
      projectTypeKey: 'software',
      projectTemplateKey: 'com.pyxis.greenhopper.jira:gh-simplified-kanban-classic',
      leadAccountId: me.accountId,
      assigneeType: 'PROJECT_LEAD',
      description: 'Demo project for TraceGuard: fictional insulin-dosing controller app. Not for medical use.',
    },
  });
  return { projectKey: p.key, created: true, message: `Created project ${p.key}.` };
}

async function existingByRef(projectKey) {
  const jql = `project = "${projectKey}" AND labels = "traceguard-demo"`;
  const map = {};
  let nextPageToken;
  for (let i = 0; i < 5; i++) {
    const path = nextPageToken
      ? route`/rest/api/3/search/jql?jql=${jql}&fields=${'summary'}&maxResults=${100}&nextPageToken=${nextPageToken}`
      : route`/rest/api/3/search/jql?jql=${jql}&fields=${'summary'}&maxResults=${100}`;
    const d = await jira(path);
    for (const iss of d.issues || []) {
      const m = /^\[([RTK]-\d+)\]/.exec(iss.fields.summary || '');
      if (m) map[m[1]] = iss.key;
    }
    nextPageToken = d.nextPageToken;
    if (!nextPageToken || d.isLast) break;
  }
  return map;
}

export async function seedIssues({ projectKey = PROJECT.key } = {}) {
  const already = await existingByRef(projectKey);
  const { issueTypes } = await getIssueTypes(projectKey);
  const storyId = pickIssueType(issueTypes, ['Story', 'Requirement', 'Task']);
  const taskId = pickIssueType(issueTypes, ['Task', 'Test']);
  const riskId = pickIssueType(issueTypes, ['Risk', 'Bug', 'Task']);

  const specs = [
    ...REQUIREMENTS.map(([ref, summary, safety]) => ({
      ref,
      issueTypeId: storyId,
      summary: `[${ref}] ${summary}`,
      labels: ['traceguard-demo', 'requirement', ...(safety ? ['safety-critical'] : [])],
      description: ['Software requirement (IEC 62304 class C item).', summary],
    })),
    ...TESTS.map(([ref, summary, , result]) => ({
      ref,
      issueTypeId: taskId,
      summary: `[${ref}] ${summary}`,
      labels: ['traceguard-demo', 'test', ...(result === 'pass' ? ['result-pass'] : result === 'fail' ? ['result-fail'] : [])],
      description: [
        'Verification test case.',
        result === 'fail'
          ? 'Last run: FAILED. Loop kept using the 13-minute-old reading for one cycle.'
          : result === 'pass'
            ? 'Last run: PASSED.'
            : 'Not run yet.',
      ],
    })),
    ...RISKS.map(([ref, summary, severity]) => ({
      ref,
      issueTypeId: riskId,
      summary: `[${ref}] ${summary}`,
      labels: ['traceguard-demo', 'risk', `severity-${severity}`],
      description: ['Hazardous situation from the ISO 14971 risk analysis.', `Severity: ${severity}.`],
    })),
  ].filter((s) => !already[s.ref]);

  let created = 0;
  for (let i = 0; i < specs.length; i += 50) {
    const batch = specs.slice(i, i + 50);
    const res = await jira(route`/rest/api/3/issue/bulk`, {
      method: 'POST',
      body: {
        issueUpdates: batch.map((s) => ({
          fields: {
            project: { key: projectKey },
            issuetype: { id: s.issueTypeId },
            summary: s.summary,
            labels: s.labels,
            description: adfText(s.description),
          },
        })),
      },
    });
    created += (res.issues || []).length;
    if (res.errors?.length) {
      throw new Error(`Some issues failed to create: ${JSON.stringify(res.errors[0])}`);
    }
  }
  return { created, skipped: Object.keys(already).length, message: `Created ${created} issues.` };
}

/** Jira search is eventually consistent: wait until every demo item is visible. */
async function allDemoKeys(projectKey) {
  const wanted = REQUIREMENTS.length + TESTS.length + RISKS.length;
  let keys = {};
  for (let attempt = 0; attempt < 8; attempt++) {
    keys = await existingByRef(projectKey);
    if (Object.keys(keys).length >= wanted) break;
    await sleep(2000);
  }
  return keys;
}

export async function seedLinks({ projectKey = PROJECT.key } = {}) {
  const keys = await allDemoKeys(projectKey);
  const pairs = [];
  for (const [ref, , reqs] of TESTS) for (const r of reqs) pairs.push([keys[ref], keys[r]]);
  for (const [ref, , , reqs] of RISKS) for (const r of reqs) pairs.push([keys[ref], keys[r]]);
  const valid = pairs.filter(([a, b]) => a && b);
  let linked = 0;
  for (let i = 0; i < valid.length; i += 8) {
    await Promise.all(
      valid.slice(i, i + 8).map(([a, b]) =>
        jira(route`/rest/api/3/issueLink`, {
          method: 'POST',
          body: { type: { name: 'Relates' }, inwardIssue: { key: a }, outwardIssue: { key: b } },
        }).then(() => linked++),
      ),
    );
  }
  return { linked, message: `Created ${linked} trace links.` };
}

export async function seedStale({ projectKey = PROJECT.key } = {}) {
  await sleep(1500);
  const keys = await allDemoKeys(projectKey);
  for (const [ref, newSummary] of STALE_EDITS) {
    if (!keys[ref]) continue;
    await jira(route`/rest/api/3/issue/${keys[ref]}`, {
      method: 'PUT',
      body: { fields: { summary: `[${ref}] ${newSummary}` } },
    });
  }
  return { message: 'Edited a requirement after its test passed (stale evidence).' };
}

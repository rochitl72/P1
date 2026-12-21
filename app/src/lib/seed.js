import { route } from '@forge/api';
import { kvs } from '@forge/kvs';
import { jira, getIssueTypes, pickIssueType, adfText } from './jira';
import { PROJECT, REQUIREMENTS, TESTS, RISKS, STALE_EDITS, REQ_DESCRIPTIONS, TEST_STEPS } from './seedData';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Keys of demo issues we created, so later steps do not depend on Jira search having indexed them yet.
const refsKey = (projectKey) => `seed-refs:${projectKey}`;
async function knownRefs(projectKey) {
  try {
    return (await kvs.get(refsKey(projectKey))) || {};
  } catch {
    return {};
  }
}
export async function clearSeedRefs(projectKey) {
  await kvs.delete(refsKey(projectKey));
}
// Issues created per call: a bulk create on a brand-new project can be slow, and Forge stops a call at 25 s.
const ISSUE_BATCH = 15;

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
  const already = { ...(await existingByRef(projectKey)), ...(await knownRefs(projectKey)) };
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
      description: ['Software requirement (IEC 62304 class C item).', REQ_DESCRIPTIONS[ref] || summary],
    })),
    ...TESTS.map(([ref, summary, , result]) => ({
      ref,
      issueTypeId: taskId,
      summary: `[${ref}] ${summary}`,
      labels: ['traceguard-demo', 'test', ...(result === 'pass' ? ['result-pass'] : result === 'fail' ? ['result-fail'] : [])],
      description: [
        'Verification test case.',
        TEST_STEPS[ref] && result !== 'fail' ? `Steps: ${TEST_STEPS[ref]}` : null,
        result === 'fail' ? TEST_STEPS[ref] || 'Last run: FAILED.' : result === 'pass' ? 'Last run: PASSED.' : 'Not run yet.',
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

  const batch = specs.slice(0, ISSUE_BATCH);
  let created = 0;
  if (batch.length) {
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
    const made = res.issues || [];
    created = made.length;
    // Bulk create returns issues in request order.
    const refs = { ...already };
    made.forEach((iss, i) => {
      if (batch[i]) refs[batch[i].ref] = iss.key;
    });
    await kvs.set(refsKey(projectKey), refs);
    if (res.errors?.length) {
      throw new Error(`Some issues failed to create: ${JSON.stringify(res.errors[0])}`);
    }
  }
  const remaining = specs.length - created;
  return {
    created,
    more: remaining > 0 && created > 0,
    message: remaining > 0 ? `Created ${created} issues, ${remaining} to go.` : `Created ${created} issues. All demo items are in place.`,
  };
}

/** Jira search is eventually consistent: wait until every demo item is visible. */
async function allDemoKeys(projectKey) {
  const wanted = REQUIREMENTS.length + TESTS.length + RISKS.length;
  let keys = {};
  for (let attempt = 0; attempt < 8; attempt++) {
    keys = { ...(await existingByRef(projectKey)), ...(await knownRefs(projectKey)) };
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

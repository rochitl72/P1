import api, { route } from '@forge/api';
import { DEFAULT_CONFIG } from './gaps';

/**
 * Call Jira as the current user (permission-aware), so Jira records who changed what.
 * Contexts with no user (product trigger, scheduled trigger, workflow validator) must pass
 * asApp: true explicitly. There is no silent fallback from the user to the app identity.
 */
export async function jira(path, { method = 'GET', body, asApp = false } = {}) {
  const opts = {
    method,
    headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
  };
  if (body !== undefined) opts.body = JSON.stringify(body);
  const res = await (asApp ? api.asApp() : api.asUser()).requestJira(path, opts);
  const text = await res.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = text;
  }
  if (!res.ok) {
    const msg =
      data && typeof data === 'object'
        ? [...(data.errorMessages || []), ...Object.entries(data.errors || {}).map(([k, v]) => `${k}: ${v}`)].join('; ') ||
          JSON.stringify(data)
        : String(data);
    const err = new Error(`Jira ${method} failed (${res.status}): ${msg}`);
    err.status = res.status;
    throw err;
  }
  return data;
}

export { roleOf, normaliseIssue, lastChange, adfToText } from './normalise';
import { normaliseIssue, changelogTruncated, VERIFICATION_PROPERTY } from './normalise';

const MAX_PAGES = 20;
const PAGE_SIZE = 100;

/** Full change history of one issue (GET /rest/api/3/issue/{key}/changelog, paged, oldest first). */
export async function fetchAllChangelog(key, { asApp = false } = {}) {
  const out = [];
  for (let startAt = 0, i = 0; i < 20; i++) {
    const d = await jira(route`/rest/api/3/issue/${key}/changelog?startAt=${startAt}&maxResults=${100}`, { asApp });
    out.push(...(d.values || []));
    startAt += (d.values || []).length;
    if (d.isLast || !(d.values || []).length || startAt >= (d.total ?? 0)) break;
  }
  return out;
}

/**
 * Fetch every requirement/test/risk issue in a project (handles paging).
 * Returns { issues, truncated }: truncated is true when the project has more than
 * MAX_PAGES x PAGE_SIZE trace items and only the first ones were analysed.
 */
export async function fetchTraceIssues(projectKey, config = DEFAULT_CONFIG, { asApp = false } = {}) {
  const safeKey = String(projectKey).replace(/[^A-Za-z0-9_]/g, '');
  const jql = `project = "${safeKey}" AND labels in ("${config.requirementLabel}","${config.testLabel}","${config.riskLabel}") ORDER BY key ASC`;
  const fields = 'summary,status,labels,issuelinks,created,updated,issuetype';
  const properties = VERIFICATION_PROPERTY;
  const out = [];
  let nextPageToken;
  let truncated = false;
  for (let page = 0; page < MAX_PAGES; page++) {
    const path = nextPageToken
      ? route`/rest/api/3/search/jql?jql=${jql}&fields=${fields}&properties=${properties}&expand=changelog&maxResults=${PAGE_SIZE}&nextPageToken=${nextPageToken}`
      : route`/rest/api/3/search/jql?jql=${jql}&fields=${fields}&properties=${properties}&expand=changelog&maxResults=${PAGE_SIZE}`;
    const data = await jira(path, { asApp });
    out.push(...(data.issues || []));
    nextPageToken = data.nextPageToken;
    if (!nextPageToken || data.isLast) break;
    if (page === MAX_PAGES - 1) truncated = true;
  }
  // Search returns only the most recent part of a long changelog. Fetch the full history for those issues.
  const partial = out.filter(changelogTruncated);
  for (let i = 0; i < partial.length; i += 10) {
    await Promise.all(
      partial.slice(i, i + 10).map(async (raw) => {
        raw.changelog = { histories: await fetchAllChangelog(raw.key, { asApp }) };
      }),
    );
  }
  return { issues: out.map((i) => normaliseIssue(i, config)).filter((i) => i.role), truncated };
}

const ISSUE_FIELDS = 'summary,status,labels,issuelinks,project,issuetype';

export async function getIssue(key, fields = ISSUE_FIELDS, { asApp = false, properties } = {}) {
  return properties
    ? jira(route`/rest/api/3/issue/${key}?fields=${fields}&properties=${properties}`, { asApp })
    : jira(route`/rest/api/3/issue/${key}?fields=${fields}`, { asApp });
}

/** The user the current call runs as. */
export async function currentUser() {
  const me = await jira(route`/rest/api/3/myself`);
  return { accountId: me.accountId, displayName: me.displayName || 'unknown user' };
}

/** Write a JSON issue property (as the user unless asApp). */
export async function setIssueProperty(key, propertyKey, value, { asApp = false } = {}) {
  return jira(route`/rest/api/3/issue/${key}/properties/${propertyKey}`, { method: 'PUT', body: value, asApp });
}

export async function getIssueTypes(projectKey) {
  const p = await jira(route`/rest/api/3/project/${projectKey}`);
  return { projectId: p.id, issueTypes: (p.issueTypes || []).filter((t) => !t.subtask) };
}

export function pickIssueType(issueTypes, preferred) {
  for (const name of preferred) {
    const t = issueTypes.find((x) => x.name.toLowerCase() === name.toLowerCase());
    if (t) return t.id;
  }
  return issueTypes[0]?.id;
}

export function adfText(paragraphs) {
  return {
    type: 'doc',
    version: 1,
    content: paragraphs.filter(Boolean).map((p) => ({ type: 'paragraph', content: [{ type: 'text', text: String(p) }] })),
  };
}

export async function createIssue({ projectKey, issueTypeId, summary, description, labels }) {
  return jira(route`/rest/api/3/issue`, {
    method: 'POST',
    body: {
      fields: {
        project: { key: projectKey },
        issuetype: { id: issueTypeId },
        summary,
        description: description ? adfText(Array.isArray(description) ? description : [description]) : undefined,
        labels,
      },
    },
  });
}

export async function linkIssues(fromKey, toKey, typeName = 'Relates') {
  return jira(route`/rest/api/3/issueLink`, {
    method: 'POST',
    body: { type: { name: typeName }, inwardIssue: { key: fromKey }, outwardIssue: { key: toKey } },
  });
}

export async function setLabels(key, add = [], remove = [], { asApp = false } = {}) {
  const ops = [...add.map((l) => ({ add: l })), ...remove.map((l) => ({ remove: l }))];
  return jira(route`/rest/api/3/issue/${key}`, { method: 'PUT', body: { update: { labels: ops } }, asApp });
}

export async function addComment(key, text, { asApp = false } = {}) {
  return jira(route`/rest/api/3/issue/${key}/comment`, { method: 'POST', body: { body: adfText([text]) }, asApp });
}

export async function siteUrl({ asApp = false } = {}) {
  try {
    const info = await jira(route`/rest/api/3/serverInfo`, { asApp });
    return info.baseUrl;
  } catch {
    return '';
  }
}

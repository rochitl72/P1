import api, { route } from '@forge/api';
import { DEFAULT_CONFIG } from './gaps';

/**
 * Call Jira as the current user (permission-aware). Some contexts (web triggers,
 * scheduled jobs) have no user, so fall back to the app identity there.
 */
export async function jira(path, { method = 'GET', body, asApp = false } = {}) {
  const opts = {
    method,
    headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
  };
  if (body !== undefined) opts.body = JSON.stringify(body);
  let res;
  try {
    res = await (asApp ? api.asApp() : api.asUser()).requestJira(path, opts);
  } catch (e) {
    if (asApp) throw e;
    res = await api.asApp().requestJira(path, opts);
  }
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

const SPEC_FIELDS = new Set(['summary', 'description', 'Acceptance Criteria', 'acceptance criteria']);
const RESULT_FIELDS = new Set(['status', 'labels', 'resolution']);

function lastChange(changelog, fieldSet) {
  let latest = null;
  for (const h of changelog?.histories || []) {
    if ((h.items || []).some((it) => fieldSet.has(it.field))) {
      if (!latest || Date.parse(h.created) > Date.parse(latest)) latest = h.created;
    }
  }
  return latest;
}

export function roleOf(labels, config = DEFAULT_CONFIG) {
  if (labels.includes(config.requirementLabel)) return 'requirement';
  if (labels.includes(config.testLabel)) return 'test';
  if (labels.includes(config.riskLabel)) return 'risk';
  return null;
}

export function normaliseIssue(raw, config = DEFAULT_CONFIG) {
  const f = raw.fields || {};
  const labels = f.labels || [];
  const links = (f.issuelinks || [])
    .map((l) => (l.outwardIssue || l.inwardIssue)?.key)
    .filter(Boolean);
  const sev = labels.find((l) => l.startsWith('severity-'));
  return {
    key: raw.key,
    id: raw.id,
    summary: f.summary || '',
    role: roleOf(labels, config),
    status: f.status?.name || '',
    statusCategory: f.status?.statusCategory?.key || '',
    labels,
    links,
    created: f.created,
    updated: f.updated,
    safety: labels.includes('safety-critical'),
    severity: sev ? sev.replace('severity-', '') : null,
    specChangedAt: lastChange(raw.changelog, SPEC_FIELDS) || f.created,
    resultChangedAt: lastChange(raw.changelog, RESULT_FIELDS) || f.updated,
  };
}

/** Fetch every requirement/test/risk issue in a project (handles paging). */
export async function fetchTraceIssues(projectKey, config = DEFAULT_CONFIG) {
  const safeKey = String(projectKey).replace(/[^A-Za-z0-9_]/g, '');
  const jql = `project = "${safeKey}" AND labels in ("${config.requirementLabel}","${config.testLabel}","${config.riskLabel}") ORDER BY key ASC`;
  const fields = 'summary,status,labels,issuelinks,created,updated,issuetype';
  const out = [];
  let nextPageToken;
  for (let page = 0; page < 20; page++) {
    const path = nextPageToken
      ? route`/rest/api/3/search/jql?jql=${jql}&fields=${fields}&expand=changelog&maxResults=${100}&nextPageToken=${nextPageToken}`
      : route`/rest/api/3/search/jql?jql=${jql}&fields=${fields}&expand=changelog&maxResults=${100}`;
    const data = await jira(path);
    out.push(...(data.issues || []));
    nextPageToken = data.nextPageToken;
    if (!nextPageToken || data.isLast) break;
  }
  return out.map((i) => normaliseIssue(i, config)).filter((i) => i.role);
}

export async function getIssue(key) {
  return jira(route`/rest/api/3/issue/${key}?fields=summary,status,labels,issuelinks,project,issuetype`);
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

export async function setLabels(key, add = [], remove = []) {
  const ops = [...add.map((l) => ({ add: l })), ...remove.map((l) => ({ remove: l }))];
  return jira(route`/rest/api/3/issue/${key}`, { method: 'PUT', body: { update: { labels: ops } } });
}

export async function addComment(key, text) {
  return jira(route`/rest/api/3/issue/${key}/comment`, { method: 'POST', body: { body: adfText([text]) } });
}

export async function siteUrl() {
  try {
    const info = await jira(route`/rest/api/3/serverInfo`);
    return info.baseUrl;
  } catch {
    return '';
  }
}

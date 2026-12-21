// World state -> the raw JSON that GET /rest/api/3/search/jql?expand=changelog&properties=traceguard-verification
// would return for the project's labelled issues. Contenders only ever see this.

import { linkedKeys } from './world.mjs';

const jiraTime = (ms) => new Date(ms).toISOString().replace('Z', '+0000');
const ROLE_LABELS = ['requirement', 'test', 'risk'];

export function toRawIssues(world) {
  const out = [];
  for (const issue of world.issues.values()) {
    if (!issue.labels.some((l) => ROLE_LABELS.includes(l))) continue; // the fetch JQL filters on role labels
    const issuelinks = linkedKeys(world, issue.key)
      .sort()
      .map((other, i) => ({
        id: `${issue.id}${i}`,
        type: { name: 'Relates', inward: 'relates to', outward: 'relates to' },
        ...(issue.key < other ? { outwardIssue: { key: other } } : { inwardIssue: { key: other } }),
      }));
    const histories = issue.history
      .slice()
      .reverse() // newest first, like Jira
      .map((h) => ({ id: h.id, author: { displayName: 'Sim User' }, created: jiraTime(h.t), items: h.items.map((it) => ({ ...it })) }));
    const raw = {
      id: issue.id,
      key: issue.key,
      fields: {
        summary: issue.summary,
        description: issue.description,
        status: { name: issue.status.name, statusCategory: { key: issue.status.category } },
        resolution: issue.resolution ? { name: issue.resolution } : null,
        labels: issue.labels.slice(),
        issuelinks,
        created: jiraTime(issue.created),
        updated: jiraTime(issue.updated),
        issuetype: { name: 'Task' },
      },
      changelog: { startAt: 0, maxResults: histories.length, total: histories.length, histories },
    };
    if (issue.verification) raw.properties = { 'traceguard-verification': { ...issue.verification } };
    out.push(raw);
  }
  return out;
}

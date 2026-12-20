/**
 * Pure normalisation of raw Jira issue JSON into the shape the gap engine reads.
 * No @forge/api import, so it runs in unit tests and in the benchmark outside Forge.
 */
import { DEFAULT_CONFIG } from './gaps.js';

/** Fields whose edits change what a requirement says (and so can invalidate its tests). */
export const SPEC_FIELDS = new Set(['summary', 'description', 'Acceptance Criteria', 'acceptance criteria']);

export const VERIFICATION_PROPERTY = 'traceguard-verification';

const ms = (t) => (t ? Date.parse(t) || 0 : 0);

/** Time of the newest changelog history that matches `pred(item)` on any of its items. */
export function lastChange(changelog, fieldSetOrPred) {
  const pred = typeof fieldSetOrPred === 'function' ? fieldSetOrPred : (it) => fieldSetOrPred.has(it.field);
  let latest = null;
  for (const h of changelog?.histories || []) {
    if ((h.items || []).some(pred)) {
      if (!latest || ms(h.created) > ms(latest)) latest = h.created;
    }
  }
  return latest;
}

const labelSet = (s) => new Set(String(s || '').split(/\s+/).filter(Boolean));

/** True when a labels changelog item changed which result labels (pass / fail) are present. */
export function resultLabelsChanged(item, config = DEFAULT_CONFIG) {
  if (item.field !== 'labels') return false;
  const from = labelSet(item.fromString);
  const to = labelSet(item.toString);
  return [config.passLabel, config.failLabel].some((l) => from.has(l) !== to.has(l));
}

export function roleOf(labels, config = DEFAULT_CONFIG) {
  if (labels.includes(config.requirementLabel)) return 'requirement';
  if (labels.includes(config.testLabel)) return 'test';
  if (labels.includes(config.riskLabel)) return 'risk';
  return null;
}

/** Pull the structured verification record (Jira issue property) off a raw issue, if any. */
export function verificationOf(raw) {
  const p = raw?.properties?.[VERIFICATION_PROPERTY];
  if (!p || typeof p !== 'object') return null;
  const result = String(p.result || '').toLowerCase();
  if (!['pass', 'fail'].includes(result) || !ms(p.recordedAt)) return null;
  return {
    result,
    build: p.build || null,
    note: p.note || null,
    tester: p.tester || null,
    testerName: p.testerName || null,
    recordedAt: p.recordedAt,
    source: p.source || null,
  };
}

const newest = (...times) => times.filter((t) => ms(t)).sort((a, b) => ms(b) - ms(a))[0] || null;

export function normaliseIssue(raw, config = DEFAULT_CONFIG) {
  const f = raw.fields || {};
  const labels = f.labels || [];
  const links = (f.issuelinks || []).map((l) => (l.outwardIssue || l.inwardIssue)?.key).filter(Boolean);
  const sev = labels.find((l) => l.startsWith('severity-'));
  const verification = verificationOf(raw);
  const hasResultLabel = labels.includes(config.passLabel) || labels.includes(config.failLabel);
  // When a result label was last added or removed. With no changelog entry, the label was set at creation.
  const labelResultAt = lastChange(raw.changelog, (it) => resultLabelsChanged(it, config)) || (hasResultLabel ? f.created || null : null);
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
    // Only real edits to what the requirement says. A requirement never edited has no spec change.
    specChangedAt: lastChange(raw.changelog, SPEC_FIELDS) || null,
    labelResultAt,
    statusChangedAt: lastChange(raw.changelog, (it) => it.field === 'status') || null,
    verification,
    resultChangedAt: newest(labelResultAt, verification?.recordedAt),
  };
}

/** True when the changelog returned with a search result is only the most recent part of the history. */
export function changelogTruncated(raw) {
  const c = raw?.changelog;
  if (!c) return false;
  const n = (c.histories || []).length;
  return typeof c.total === 'number' && c.total > n;
}

/** Flatten Atlassian Document Format to plain text (paragraphs and list items on their own lines). */
export function adfToText(node) {
  if (node == null) return '';
  if (typeof node === 'string') return node;
  const parts = [];
  const walk = (n, depth) => {
    if (!n) return;
    if (Array.isArray(n)) return n.forEach((c) => walk(c, depth));
    if (n.type === 'text') return parts.push(n.text || '');
    if (n.type === 'hardBreak') return parts.push('\n');
    if (n.type === 'mention') return parts.push(n.attrs?.text || '');
    if (n.type === 'listItem') parts.push('- ');
    walk(n.content, depth + 1);
    if (['paragraph', 'heading', 'listItem', 'codeBlock', 'blockquote', 'tableRow'].includes(n.type)) parts.push('\n');
    if (n.type === 'tableCell' || n.type === 'tableHeader') parts.push(' | ');
  };
  walk(node, 0);
  return parts
    .join('')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

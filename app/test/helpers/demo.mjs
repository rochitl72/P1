import { REQUIREMENTS, TESTS, RISKS, STALE_EDITS } from '../../src/lib/seedData.js';

/** Build normalised issues the way Jira returns them after the seeder runs. */
export function demoIssues() {
  const t0 = Date.parse('2026-12-15T10:00:00Z');
  const staleTime = new Date(t0 + 120_000).toISOString();
  const created = new Date(t0).toISOString();
  const issues = new Map();
  const add = (ref, role, summary, labels) => {
    const hasResult = labels.includes('result-pass') || labels.includes('result-fail');
    issues.set(ref, {
      key: ref, summary, role, status: 'To Do', statusCategory: 'new', labels, links: [], created,
      specChangedAt: null, labelResultAt: hasResult ? created : null, resultChangedAt: hasResult ? created : null, verification: null,
      safety: labels.includes('safety-critical'), severity: (labels.find((l) => l.startsWith('severity-')) || '').replace('severity-', '') || null,
    });
  };

  for (const [ref, s, safety] of REQUIREMENTS) add(ref, 'requirement', s, ['requirement', ...(safety ? ['safety-critical'] : [])]);
  for (const [ref, s, , r] of TESTS) add(ref, 'test', s, ['test', ...(r === 'pass' ? ['result-pass'] : r === 'fail' ? ['result-fail'] : [])]);
  for (const [ref, s, sev] of RISKS) add(ref, 'risk', s, ['risk', `severity-${sev}`]);

  const link = (a, b) => {
    issues.get(a).links.push(b);
    issues.get(b).links.push(a);
  };
  for (const [ref, , reqs] of TESTS) reqs.forEach((r) => link(ref, r));
  for (const [ref, , , reqs] of RISKS) reqs.forEach((r) => link(ref, r));
  for (const [ref] of STALE_EDITS) issues.get(ref).specChangedAt = staleTime;
  return [...issues.values()];
}


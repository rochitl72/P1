// The simulated project. The world keeps two things side by side:
//  - the truth (every spec edit with its kind, every real test result, the links), which the oracle reads;
//  - what Jira would store (labels, status, resolution, changelog histories, an optional verification
//    property, the "updated" time), which jiraJson.mjs turns into raw API JSON for the contenders.
// The two are updated together by every event, so the contenders see what Jira would really show.

import { SIM, EPOCH, DAY, FIX_KEY_OFFSET, PROJECT } from '../config.mjs';
import { stream } from './rng.mjs';

const PASS = 'result-pass';
const FAIL = 'result-fail';
const NOISE_LABELS = ['regression-suite', 'sprint-42', 'needs-review', 'env-staging', 'flaky-infra'];

export const at = (day, frac = 0) => EPOCH + Math.round((day + frac) * DAY);
const linkId = (a, b) => (a < b ? `${a}~${b}` : `${b}~${a}`);
const numKey = (k) => Number(k.split('-')[1]);

function newIssue(world, key, role, t, extra = {}) {
  const issue = {
    key,
    id: String(10_000 + numKey(key)),
    role, // the role the issue was created with; the label is what counts
    summary: `${role} ${key} v1`,
    description: `Text of ${key} v1`,
    created: t,
    updated: t,
    labels: [role],
    status: { name: 'To Do', category: 'new' },
    resolution: null,
    history: [],
    specEdits: [], // truth: [{ t, kind: 'substantive' | 'editorial' }]
    results: [], // truth: [{ t, result: 'pass' | 'fail' }]
    verification: null,
    ...extra,
  };
  world.issues.set(key, issue);
  return issue;
}

function addHistory(issue, t, items) {
  issue.history.push({ id: String(issue.history.length + 1 + Number(issue.id) * 1000), t, items });
  if (t > issue.updated) issue.updated = t;
}

function setLabels(issue, t, next) {
  const from = issue.labels.join(' ');
  const to = next.join(' ');
  if (from === to) return; // Jira writes no changelog entry when nothing changes
  issue.labels = next;
  addHistory(issue, t, [{ field: 'labels', fieldtype: 'jira', fromString: from, toString: to }]);
}

const adj = (world, k) => {
  let s = world.adj.get(k);
  if (!s) world.adj.set(k, (s = new Set()));
  return s;
};
export function link(world, a, b) {
  world.links.add(linkId(a, b));
  adj(world, a).add(b);
  adj(world, b).add(a);
}
export function unlink(world, id) {
  world.links.delete(id);
  const [a, b] = id.split('~');
  world.adj.get(a)?.delete(b);
  world.adj.get(b)?.delete(a);
}
export function linkedKeys(world, key) {
  return [...(world.adj.get(key) ?? [])];
}

// ---- actions shared by events and by the team's fixes ----

export function editSpec(issue, t, kind) {
  const field = issue.specEdits.length % 2 === 0 ? 'summary' : 'description';
  const v = issue.specEdits.length + 2;
  const before = issue[field];
  const after = `${issue.role} ${issue.key} v${v}${kind === 'editorial' ? ' (wording)' : ''}`;
  issue[field] = after;
  issue.specEdits.push({ t, kind });
  addHistory(issue, t, [{ field, fieldtype: 'jira', fromString: before, toString: after }]);
}

/**
 * Record a test result the way TraceGuard's record-test-result action does: swap the result labels,
 * and if the same label is already there take it off and put it back, so Jira writes a changelog
 * entry. Also store a structured verification record (issue property).
 */
export function recordResult(issue, t, result) {
  const add = result === 'pass' ? PASS : FAIL;
  const remove = result === 'pass' ? FAIL : PASS;
  if (issue.labels.includes(add)) setLabels(issue, t, issue.labels.filter((l) => l !== add));
  setLabels(issue, t + 1000, [...issue.labels.filter((l) => l !== remove && l !== add), add]);
  issue.results.push({ t: t + 1000, result });
  issue.verification = { result, build: 'sim', recordedAt: new Date(t + 1000).toISOString(), tester: 'sim-tester', testerName: 'Sim Tester', source: 'traceguard-rovo' };
}

function closeWontDo(issue, t) {
  if (issue.status.category === 'done') return;
  const from = issue.status.name;
  issue.status = { name: 'Done', category: 'done' };
  issue.resolution = "Won't Do";
  addHistory(issue, t, [
    { field: 'status', fieldtype: 'jira', fromString: from, toString: 'Done' },
    { field: 'resolution', fieldtype: 'jira', fromString: null, toString: "Won't Do" },
  ]);
}

function noise(issue, t, u) {
  if (u < 0.5) {
    const free = NOISE_LABELS.filter((l) => !issue.labels.includes(l));
    if (free.length) {
      setLabels(issue, t, [...issue.labels, free[Math.floor(u * 2 * free.length) % free.length]]);
      return;
    }
  }
  issue.updated = Math.max(issue.updated, t); // a comment: no changelog entry, only "updated" moves
}

export function createRequirement(world, t, safety, fix = false) {
  const key = nextKey(world, fix);
  return newIssue(world, key, 'requirement', t, { labels: ['requirement', ...(safety ? ['safety-critical'] : [])] });
}
export function createTest(world, t, fix = false) {
  return newIssue(world, nextKey(world, fix), 'test', t);
}
export function createRisk(world, t, critical, fix = false) {
  return newIssue(world, nextKey(world, fix), 'risk', t, { labels: ['risk', critical ? 'severity-critical' : 'severity-major'] });
}

function nextKey(world, fix) {
  if (fix) return `${PROJECT}-${FIX_KEY_OFFSET + ++world.fixCounter}`;
  return `${PROJECT}-${++world.counter}`;
}

export function removeLabel(issue, t, label) {
  if (issue.labels.includes(label)) setLabels(issue, t, issue.labels.filter((l) => l !== label));
}

// ---- world creation ----

export function createWorld(seed, size) {
  const world = { seed, size, issues: new Map(), links: new Set(), adj: new Map(), decisions: {}, counter: 0, fixCounter: 0 };
  const r = stream(seed, 'init', size);
  const pick = (lo, hi) => lo + Math.floor(r() * (hi - lo + 1));
  const reqs = [];
  for (let i = 0; i < size; i++) {
    const req = createRequirement(world, at(-60, r()), r() < SIM.safetyShare);
    editSpec(req, at(-40, r()), 'substantive'); // last edit before verification
    reqs.push(req);
    const nTests = pick(...SIM.testsPerRequirement);
    for (let j = 0; j < nTests; j++) {
      const t = createTest(world, at(-50, r()));
      link(world, req.key, t.key);
      recordResult(t, at(-30, r()), 'pass'); // passing run after the requirement's last edit
    }
  }
  const nRisks = Math.round(size * SIM.risksPerRequirement);
  for (let i = 0; i < nRisks; i++) {
    const risk = createRisk(world, at(-55, r()), r() < SIM.criticalRiskShare);
    const n = pick(...SIM.controlsPerRisk);
    const chosen = new Set();
    while (chosen.size < Math.min(n, reqs.length)) chosen.add(reqs[Math.floor(r() * reqs.length)].key);
    for (const k of chosen) link(world, risk.key, k);
  }
  return world;
}

// ---- one simulated day ----

/**
 * Run the events of one day. Draws are keyed by (seed, day, issue key, kind), so an issue gets the
 * same events in every contender's copy of the world.
 */
export function runDay(world, day) {
  const { rates } = SIM;
  const scale = world.size / 100;
  const events = [];
  const keys = [...world.issues.keys()].sort((a, b) => numKey(a) - numKey(b));
  for (const key of keys) {
    const issue = world.issues.get(key);
    if (issue.labels.includes('requirement')) {
      for (const kind of ['substantive', 'editorial']) {
        const r = stream(world.seed, 'd', day, key, kind);
        if (r() < (kind === 'substantive' ? rates.substantiveEdit : rates.editorialEdit)) {
          events.push({ t: at(day, r()), key, kind, run: (tt) => editSpec(issue, tt, kind) });
        }
      }
      const r = stream(world.seed, 'd', day, key, 'newUnrunTest');
      if (r() < rates.newUnrunTest) {
        events.push({ t: at(day, r()), key, kind: 'newUnrunTest', run: (tt) => link(world, key, createTest(world, tt).key) });
      }
    } else if (issue.labels.includes('test')) {
      let r = stream(world.seed, 'd', day, key, 'rerun');
      if (r() < rates.testRerun) {
        const t = at(day, r());
        const result = r() < rates.rerunFails ? 'fail' : 'pass';
        events.push({ t, key, kind: 'rerun', run: (tt) => recordResult(issue, tt, result) });
      }
      r = stream(world.seed, 'd', day, key, 'wontdo');
      if (r() < rates.wontDo) {
        events.push({ t: at(day, r()), key, kind: 'wontdo', run: (tt) => closeWontDo(issue, tt) });
      }
      r = stream(world.seed, 'd', day, key, 'noise');
      if (r() < rates.noise) {
        const t = at(day, r());
        const u = r();
        events.push({ t, key, kind: 'noise', run: (tt) => noise(issue, tt, u) });
      }
    }
  }
  for (const id of [...world.links].sort()) {
    const r = stream(world.seed, 'd', day, id, 'unlink');
    if (r() < rates.linkRemoved) events.push({ t: at(day, r()), key: id, kind: 'unlink', run: () => unlink(world, id) });
  }
  let r = stream(world.seed, 'd', day, 'project', 'newReq');
  if (r() < rates.newRequirement * scale) {
    const t = at(day, r());
    const safety = r() < SIM.safetyShare;
    events.push({ t, key: '~project', kind: 'newReq', run: (tt) => createRequirement(world, tt, safety) });
  }
  r = stream(world.seed, 'd', day, 'project', 'newRisk');
  if (r() < rates.newRisk * scale) {
    const t = at(day, r());
    const critical = r() < SIM.criticalRiskShare;
    events.push({ t, key: '~project', kind: 'newRisk', run: (tt) => createRisk(world, tt, critical) });
  }
  events.sort((a, b) => a.t - b.t || (a.key < b.key ? -1 : a.key > b.key ? 1 : 0) || (a.kind < b.kind ? -1 : 1));
  for (const e of events) {
    e.run(e.t);
  }
  return events.length;
}

export function cloneWorld(world) {
  return structuredClone(world);
}

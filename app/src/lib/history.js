import { kvs } from '@forge/kvs';

const key = (projectKey) => `history:${projectKey}`;
const MAX_POINTS = 60;
const SIX_HOURS = 6 * 3600 * 1000;

export async function getHistory(projectKey) {
  try {
    return (await kvs.get(key(projectKey))) || [];
  } catch {
    return [];
  }
}

/** Record a coverage snapshot. Replaces the last point if it is recent and unchanged. */
export async function recordSnapshot(projectKey, summary, at = Date.now(), source = 'view') {
  try {
    const history = await getHistory(projectKey);
    const point = { t: at, coverage: summary.coverage, riskCoverage: summary.riskCoverage, gaps: summary.gapCount, source };
    const last = history[history.length - 1];
    if (last && last.source !== 'sample' && at - last.t < SIX_HOURS) {
      history[history.length - 1] = point;
    } else if (!last || last.coverage !== point.coverage || last.riskCoverage !== point.riskCoverage || last.gaps !== point.gaps) {
      history.push(point);
    }
    await kvs.set(key(projectKey), history.slice(-MAX_POINTS));
    return history.slice(-MAX_POINTS);
  } catch {
    return [];
  }
}

/** Demo only: back-dated points so the trend chart tells a story. */
export async function seedDemoHistory(projectKey) {
  const day = 24 * 3600 * 1000;
  const now = Date.now();
  const shape = [
    [7, 32, 20, 19],
    [6, 36, 30, 18],
    [5, 45, 30, 16],
    [4, 50, 40, 15],
    [3, 59, 50, 14],
    [2, 64, 50, 13],
    [1, 68, 60, 12],
  ];
  const points = shape.map(([d, coverage, riskCoverage, gaps]) => ({ t: now - d * day, coverage, riskCoverage, gaps, source: 'sample' }));
  await kvs.set(key(projectKey), points);
  return points.length;
}

export async function clearHistory(projectKey) {
  try {
    await kvs.delete(key(projectKey));
  } catch {
    // nothing to clear
  }
}

const TRACKED = 'tracked-projects';
const MAX_TRACKED = 20;

/** Projects whose page has been opened; the daily snapshot records their coverage. */
export async function getTrackedProjects() {
  try {
    return (await kvs.get(TRACKED)) || [];
  } catch {
    return [];
  }
}

export async function trackProject(projectKey) {
  try {
    const list = await getTrackedProjects();
    if (list.includes(projectKey)) return;
    await kvs.set(TRACKED, [...list, projectKey].slice(-MAX_TRACKED));
  } catch {
    // tracking is best effort
  }
}

export async function untrackProject(projectKey) {
  try {
    const list = await getTrackedProjects();
    if (list.includes(projectKey)) await kvs.set(TRACKED, list.filter((k) => k !== projectKey));
  } catch {
    // best effort
  }
}

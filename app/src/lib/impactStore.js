import { kvs } from '@forge/kvs';

/** Change-impact decisions: one KVS document per project, impact:{projectKey} → { [reqKey]: record + history }. */
const key = (p) => `impact:${String(p).toUpperCase()}`;

export async function getDecisions(projectKey) {
  try {
    return (await kvs.get(key(projectKey))) || {};
  } catch {
    return {};
  }
}

export async function saveDecision(projectKey, reqKey, record) {
  const all = await getDecisions(projectKey);
  const history = [...(all[reqKey]?.history || []), record].slice(-10);
  all[reqKey] = { ...record, history };
  await kvs.set(key(projectKey), all);
  return all[reqKey];
}

export async function clearDecisions(projectKey) {
  try {
    await kvs.delete(key(projectKey));
  } catch {
    // nothing to clear
  }
}

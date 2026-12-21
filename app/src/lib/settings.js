import { kvs } from '@forge/kvs';

/** Per-project settings, stored in Forge KVS as settings:{projectKey} → { evidenceSpaceKey }. */
const key = (projectKey) => `settings:${String(projectKey).toUpperCase()}`;

export async function getSettings(projectKey) {
  try {
    return (await kvs.get(key(projectKey))) || {};
  } catch {
    return {};
  }
}

export async function saveSettings(projectKey, patch) {
  const next = { ...(await getSettings(projectKey)), ...patch };
  await kvs.set(key(projectKey), next);
  return next;
}

export async function clearSettings(projectKey) {
  try {
    await kvs.delete(key(projectKey));
  } catch {
    // nothing to clear
  }
}

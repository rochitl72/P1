// Loads TraceGuard's real engine code from src/lib, read-only.
//  - analyse and DEFAULT_CONFIG come from src/lib/gaps.js.
//  - normaliseIssue comes from src/lib/normalise.js (pure, no @forge/api) once that module exists.
//    TODO(normalise.js): until then, jira.js cannot be imported outside Forge (it imports @forge/api
//    and uses an extension-less import), so we load jira.js's own source with those two import lines
//    replaced. The functions under test are byte-for-byte the shipped ones. Delete this fallback once
//    normalise.js has landed.
//  - classifyEdit comes from src/lib/impact.js if it exists.

import { readFile, writeFile, mkdtemp, access } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const LIB = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'src', 'lib');
const exists = (p) => access(p).then(() => true, () => false);

export async function loadEngine() {
  const gaps = await import(pathToFileURL(join(LIB, 'gaps.js')).href);
  let normalise;
  let normaliseSource;
  if (await exists(join(LIB, 'normalise.js'))) {
    normalise = await import(pathToFileURL(join(LIB, 'normalise.js')).href);
    normaliseSource = 'src/lib/normalise.js';
  } else {
    const src = await readFile(join(LIB, 'jira.js'), 'utf8');
    const shimmed = src
      .replace(/^import api, \{ route \} from '@forge\/api';$/m, 'const api = null; const route = () => { throw new Error("no Forge in TraceBench"); };')
      .replace(/^import \{ DEFAULT_CONFIG \} from '\.\/gaps';$/m, `import { DEFAULT_CONFIG } from ${JSON.stringify(pathToFileURL(join(LIB, 'gaps.js')).href)};`);
    if (shimmed.includes("from '@forge/api'") || shimmed.includes("from './gaps'")) throw new Error('jira.js imports changed; update bench/lib/engine.mjs');
    const dir = await mkdtemp(join(tmpdir(), 'tracebench-'));
    const file = join(dir, 'jira-shim.mjs');
    await writeFile(file, shimmed);
    normalise = await import(pathToFileURL(file).href);
    normaliseSource = 'src/lib/jira.js (shim, normalise.js not present yet)';
  }
  let impact = null;
  if (await exists(join(LIB, 'impact.js'))) impact = await import(pathToFileURL(join(LIB, 'impact.js')).href);
  return {
    analyse: gaps.analyse,
    DEFAULT_CONFIG: gaps.DEFAULT_CONFIG,
    normaliseIssue: normalise.normaliseIssue,
    classifyEdit: impact?.classifyEdit ?? null,
    sources: { analyse: 'src/lib/gaps.js', normaliseIssue: normaliseSource, classifyEdit: impact ? 'src/lib/impact.js' : null },
  };
}

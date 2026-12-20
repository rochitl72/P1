// 3.4: determinism (same issues in any order -> byte-identical output) and engine speed.

import { createHash } from 'node:crypto';
import { createWorld, runDay } from './world.mjs';
import { toRawIssues } from './jiraJson.mjs';
import { stream, shuffle } from './rng.mjs';

const sha = (x) => createHash('sha256').update(JSON.stringify(x)).digest('hex');

function normalisedWorld(engine, size, seed, days = 28) {
  const w = createWorld(seed, size);
  for (let d = 1; d <= days; d++) runDay(w, d);
  return toRawIssues(w)
    .map((r) => engine.normaliseIssue(r, engine.DEFAULT_CONFIG))
    .filter((i) => i.role);
}

export function determinism(engine, { runs = 1000, size = 100, seed = 7 } = {}) {
  const issues = normalisedWorld(engine, size, seed);
  const next = stream(seed, 'shuffle');
  const hashes = new Map();
  for (let i = 0; i < runs; i++) {
    const input = shuffle(issues, next).map((x) => structuredClone(x));
    const h = sha(engine.analyse(input, engine.DEFAULT_CONFIG));
    hashes.set(h, (hashes.get(h) || 0) + 1);
  }
  // Which parts of the output move with input order? (diagnostic only)
  const a = engine.analyse(shuffle(issues, stream(seed, 'diag', 1)), engine.DEFAULT_CONFIG);
  const b = engine.analyse(shuffle(issues, stream(seed, 'diag', 2)), engine.DEFAULT_CONFIG);
  const unstableParts = Object.keys(a).filter((k) => sha(a[k]) !== sha(b[k]));
  return { runs, issues: issues.length, distinctHashes: hashes.size, pass: hashes.size === 1, firstHash: [...hashes.keys()][0], unstableParts };
}

const median = (xs) => {
  const s = xs.slice().sort((x, y) => x - y);
  return s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2;
};

export function speed(engine, { sizes = [50, 500, 2000, 10000], reps = 20 } = {}) {
  const rows = [];
  for (const n of sizes) {
    // About 3 issues per requirement (1.5 tests, 0.5 risks); build a world big enough, keep the first n.
    const all = normalisedWorld(engine, Math.ceil(n / 3) + 5, 11, 28);
    const issues = all.sort((x, y) => Number(x.key.split('-')[1]) - Number(y.key.split('-')[1])).slice(0, n);
    const times = [];
    engine.analyse(issues, engine.DEFAULT_CONFIG); // warm-up
    for (let i = 0; i < reps; i++) {
      const t0 = process.hrtime.bigint();
      engine.analyse(issues, engine.DEFAULT_CONFIG);
      times.push(Number(process.hrtime.bigint() - t0) / 1e6);
    }
    rows.push({ issues: issues.length, medianMs: Number(median(times).toFixed(2)), minMs: Number(Math.min(...times).toFixed(2)), maxMs: Number(Math.max(...times).toFixed(2)) });
  }
  return rows;
}

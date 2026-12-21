#!/usr/bin/env node
// TraceBench: `npm run bench` (full) or `npm run bench -- --quick` (about a tenth of the seeds).
// Writes bench/results/{results.json, RESULTS.md, chart.svg, chart-highs.svg}.
// Exits 1 if the determinism check fails, so the benchmark doubles as a test.

import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import os from 'node:os';

import { SIM, RUNS, QUICK_RUNS } from './config.mjs';
import { loadEngine } from './lib/engine.mjs';
import { runSeed, GAP_TYPES } from './lib/simulate.mjs';
import * as C from './lib/contenders.mjs';
import { evaluateGuardrail } from './lib/guardrail.mjs';
import { determinism, speed } from './lib/checks.mjs';
import { writeReport } from './lib/report.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const OUT = join(HERE, 'results');
const quick = process.argv.includes('--quick');

const CONTENDERS = [
  { name: 'TraceGuard', role: 'contender', make: (e) => C.traceGuard(e) },
  { name: 'Naive link coverage', role: 'contender', make: () => C.naive() },
  { name: 'Week-old perfect matrix', role: 'contender', make: () => C.perfect(), day: 'weekOld' },
  { name: 'Perfect tool on day 29', role: 'reference', make: () => C.perfect() },
  { name: 'No fixing', role: 'reference', make: () => C.nothing() },
];

function git(args) {
  try {
    return execFileSync('git', args, { cwd: HERE, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  } catch {
    return null;
  }
}

const round = (x, d = 2) => (x === null || Number.isNaN(x) ? null : Number(x.toFixed(d)));

function aggregate(runs, names) {
  const out = {};
  for (const name of names) {
    const rs = runs.map((r) => r.contenders[name]);
    const n = rs.length;
    const highs = rs.map((r) => r.auditHigh);
    const after = rs.map((r) => r.highAfterFix);
    const perType = {};
    for (const t of GAP_TYPES) {
      const s = { tp: 0, fp: 0, fn: 0, sevDiff: 0 };
      for (const r of rs) for (const k of ['tp', 'fp', 'fn', 'sevDiff']) s[k] += r.perType[t]?.[k] ?? 0;
      perType[t] = {
        ...s,
        recall: s.tp + s.fn ? round((100 * s.tp) / (s.tp + s.fn), 1) : null,
        precision: s.tp + s.fp ? round((100 * s.tp) / (s.tp + s.fp), 1) : null,
      };
    }
    const auditHighTypes = {};
    for (const r of rs) for (const [t, v] of Object.entries(r.auditHighTypes)) auditHighTypes[t] = (auditHighTypes[t] || 0) + v;
    for (const t of Object.keys(auditHighTypes)) auditHighTypes[t] = round(auditHighTypes[t] / n);
    out[name] = {
      audits: n,
      pctAuditsWithHigh: round((100 * highs.filter((h) => h > 0).length) / n, 1),
      highPerAudit: { mean: round(highs.reduce((a, b) => a + b, 0) / n), min: Math.min(...highs), max: Math.max(...highs) },
      pctWithHighRightAfterFix: round((100 * after.filter((h) => h > 0).length) / n, 1),
      highRightAfterFix: { mean: round(after.reduce((a, b) => a + b, 0) / n), min: Math.min(...after), max: Math.max(...after) },
      meanReported: round(rs.reduce((a, r) => a + r.reported, 0) / n, 1),
      auditHighByType: auditHighTypes,
      day29: perType,
    };
  }
  return out;
}

async function main() {
  const engine = await loadEngine();
  const plan = quick ? QUICK_RUNS : RUNS;
  const contenders = CONTENDERS.map((c) => ({ name: c.name, day: c.day, run: c.make(engine) }));
  const names = CONTENDERS.map((c) => c.name);

  const simulation = [];
  for (const { size, seeds } of plan) {
    const t0 = Date.now();
    const runs = [];
    for (let s = 1; s <= seeds; s++) runs.push(runSeed(s, size, contenders));
    const truthHigh = runs.map((r) => r.truthHigh);
    simulation.push({
      size,
      seeds,
      day29TrueHighPerProject: { mean: round(truthHigh.reduce((a, b) => a + b, 0) / seeds), min: Math.min(...truthHigh), max: Math.max(...truthHigh) },
      contenders: aggregate(runs, names),
    });
    console.log(`simulation size ${size}: ${seeds} seeds in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  }

  const corpus = JSON.parse(await readFile(join(HERE, 'edits.json'), 'utf8'));
  const guardrail = engine.classifyEdit
    ? evaluateGuardrail(engine.classifyEdit, corpus)
    : { skipped: 'src/lib/impact.js (classifyEdit) is not on this branch yet; rerun after it lands.', n: corpus.edits.length };
  console.log(guardrail.skipped ? `guardrail: skipped (${guardrail.skipped})` : `guardrail: ${guardrail.ruleGroupSubstantive.pctForced}% forced, ${guardrail.editorialEligible.pctEligible}% editorial eligible`);

  const det = determinism(engine, { runs: quick ? 100 : 1000 });
  console.log(`determinism: ${det.pass ? 'PASS' : 'FAIL'} (${det.distinctHashes} distinct hashes over ${det.runs} shuffles)`);
  const spd = speed(engine, { reps: 20 });
  console.log(`speed: ${spd.map((r) => `${r.issues} issues ${r.medianMs} ms`).join(', ')}`);

  const results = {
    tracebench: 1,
    command: quick ? 'npm run bench -- --quick' : 'npm run bench',
    engine: { ...engine.sources, commit: git(['rev-parse', '--short', 'HEAD']), srcLibDirty: git(['status', '--porcelain', '--', '../src/lib']) ? true : false },
    config: { sim: SIM, runs: plan, contenders: CONTENDERS.map(({ name, role, day }) => ({ name, role, buildsListOn: day === 'weekOld' ? `start of day ${SIM.weekOldDay}` : `start of day ${SIM.reportDay}` })) },
    simulation,
    guardrail,
    determinism: det,
    // Timings vary by machine and run; everything above this line is byte-identical for the same code.
    speed: { node: process.version, platform: `${os.platform()} ${os.arch()}`, cpu: os.cpus()[0]?.model ?? 'unknown', cores: os.cpus().length, reps: 20, rows: spd },
  };

  await mkdir(OUT, { recursive: true });
  await writeFile(join(OUT, 'results.json'), JSON.stringify(results, null, 2) + '\n');
  await writeReport(results, OUT);
  console.log(`wrote ${join('bench', 'results')}/RESULTS.md, results.json, chart.svg, chart-highs.svg`);
  if (!det.pass) process.exitCode = 1;
}

main().catch((e) => {
  console.error(e);
  process.exit(2);
});

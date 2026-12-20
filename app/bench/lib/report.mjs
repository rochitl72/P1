// Turns results.json into RESULTS.md and two SVG bar charts. Every number here is read from results.

import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const f = (x, d = 1) => (x === null || x === undefined ? 'n/a' : Number(x).toFixed(d));
const pct = (x) => (x === null || x === undefined ? 'n/a' : `${f(x)}%`);

const PCT_CHART_SIZE = 25; // the share-of-audits metric saturates at 100% on bigger projects
const HIGH_CHART_SIZE = 100;

function barChart({ title, subtitle, bars, unit, max, footnote }) {
  const W = 720, H = 420, left = 60, right = 24, top = 78, bottom = 116;
  const plotW = W - left - right, plotH = H - top - bottom;
  const slot = plotW / bars.length, barW = Math.min(110, slot * 0.5);
  const ticks = 5;
  const y = (v) => top + plotH - (v / max) * plotH;
  let s = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" font-family="system-ui, -apple-system, Segoe UI, Roboto, sans-serif" role="img" aria-label="${esc(title)}">\n`;
  s += `<rect width="${W}" height="${H}" fill="#ffffff"/>\n`;
  s += `<text x="${left}" y="32" font-size="18" font-weight="600" fill="#191919">${esc(title)}</text>\n`;
  s += `<text x="${left}" y="54" font-size="13" fill="#666666">${esc(subtitle)}</text>\n`;
  for (let i = 0; i <= ticks; i++) {
    const v = (max / ticks) * i;
    s += `<line x1="${left}" x2="${W - right}" y1="${y(v)}" y2="${y(v)}" stroke="${i === 0 ? '#999999' : '#e6e6e6'}" stroke-width="1"/>\n`;
    s += `<text x="${left - 8}" y="${y(v) + 4}" font-size="11" fill="#666666" text-anchor="end">${Number.isInteger(v) ? v : v.toFixed(1)}${unit}</text>\n`;
  }
  bars.forEach((b, i) => {
    const cx = left + slot * i + slot / 2;
    const h = Math.max(0, (b.value / max) * plotH);
    const x = cx - barW / 2, yy = top + plotH - h;
    const r = Math.min(4, h);
    // Rounded top, square base.
    s += `<path d="M${x},${top + plotH} V${yy + r} Q${x},${yy} ${x + r},${yy} H${x + barW - r} Q${x + barW},${yy} ${x + barW},${yy + r} V${top + plotH} Z" fill="${b.color}"><title>${esc(b.label)}: ${esc(b.text)}</title></path>\n`;
    s += `<text x="${cx}" y="${yy - 8}" font-size="15" font-weight="600" fill="#191919" text-anchor="middle">${esc(b.text)}</text>\n`;
    const words = b.label.split(' ');
    const lines = [];
    for (const w of words) {
      if (lines.length && (lines[lines.length - 1] + ' ' + w).length <= 16) lines[lines.length - 1] += ' ' + w;
      else lines.push(w);
    }
    lines.forEach((ln, j) => {
      s += `<text x="${cx}" y="${top + plotH + 20 + j * 16}" font-size="13" fill="#191919" text-anchor="middle">${esc(ln)}</text>\n`;
    });
  });
  footnote.forEach((ln, j) => {
    s += `<text x="${left}" y="${H - 22 + j * 14 - (footnote.length - 1) * 14}" font-size="11" fill="#666666">${esc(ln)}</text>\n`;
  });
  s += `</svg>\n`;
  return s;
}

export async function writeReport(res, outDir) {
  const contenders = res.config.contenders;
  const main = contenders.filter((c) => c.role === 'contender').map((c) => c.name);
  const refs = contenders.filter((c) => c.role === 'reference').map((c) => c.name);
  const all = [...main, ...refs];
  const sims = res.simulation;
  const pctSim = sims.find((s) => s.size === PCT_CHART_SIZE) ?? sims[0];
  const chartSim = sims.find((s) => s.size === HIGH_CHART_SIZE) ?? sims[0];
  const colors = { TraceGuard: '#257de0' };
  const grey = '#8c8c8c';

  const footnote = (sim) => [
    `${sim.seeds} seeded 30-day simulations of a ${sim.size}-requirement project. Each team fixes everything its tool shows`,
    `on day 29; an independent oracle audits the true state at the end of day 30. Simulated data, author-set rates.`,
    `Reproduce: cd app && ${res.command}`,
  ];
  await writeFile(
    join(outDir, 'chart.svg'),
    barChart({
      title: 'Audits with ≥1 high-severity finding',
      subtitle: `TraceBench, ${pctSim.size} requirements, ${pctSim.seeds} seeds (lower is better)`,
      bars: main.map((n) => ({ label: n, value: pctSim.contenders[n].pctAuditsWithHigh, text: pct(pctSim.contenders[n].pctAuditsWithHigh), color: colors[n] ?? grey })),
      unit: '%',
      max: 100,
      footnote: footnote(pctSim),
    }),
  );
  const maxHigh = Math.max(...main.map((n) => chartSim.contenders[n].highPerAudit.mean));
  const niceMax = Math.max(1, Math.ceil(maxHigh / 5) * 5);
  await writeFile(
    join(outDir, 'chart-highs.svg'),
    barChart({
      title: 'High-severity findings per audit (mean)',
      subtitle: `TraceBench, ${chartSim.size} requirements, ${chartSim.seeds} seeds (lower is better)`,
      bars: main.map((n) => ({ label: n, value: chartSim.contenders[n].highPerAudit.mean, text: f(chartSim.contenders[n].highPerAudit.mean, 1), color: colors[n] ?? grey })),
      unit: '',
      max: niceMax,
      footnote: footnote(chartSim),
    }),
  );

  const L = [];
  const p = (...xs) => L.push(...xs);
  p('# TraceBench results', '');
  p('> Generated by `bench/run.mjs` from `results.json`. Do not edit by hand: re-run instead.', '');
  p('**Question.** Teams fix what their tooling shows them. On audit day, how many high-severity findings are left with each approach?', '');
  p('**Reproduce.** `cd app && ' + res.command + '` (plain Node 20+, no dependencies, no network, under a minute on a laptop). Same code, same numbers: every result except the timings is seeded and deterministic.', '');
  p(`**Engine under test.** \`analyse\` from \`${res.engine.analyse}\`, \`normaliseIssue\` from \`${res.engine.normaliseIssue}\`, \`classifyEdit\` from \`${res.engine.classifyEdit ?? 'not available'}\`. Commit \`${res.engine.commit ?? 'unknown'}\`${res.engine.srcLibDirty ? ' (with uncommitted changes in src/lib)' : ''}.`, '');

  p('## Headline', '');
  p(`![Audits with at least one high-severity finding](chart.svg) ![High findings per audit](chart-highs.svg)`, '');
  p(`Left chart: ${pctSim.size}-requirement projects, ${pctSim.seeds} seeds. Right chart and table: ${chartSim.size}-requirement projects, ${chartSim.seeds} seeds.`, '');
  p('| Approach | Audits with ≥1 high finding | High findings per audit, mean (range) | High findings left right after the day-29 fix |', '|---|---|---|---|');
  for (const n of all) {
    const c = chartSim.contenders[n];
    p(`| ${n}${refs.includes(n) ? ' *(reference)*' : ''} | ${pct(c.pctAuditsWithHigh)} | ${f(c.highPerAudit.mean, 2)} (${c.highPerAudit.min}–${c.highPerAudit.max}) | ${f(c.highRightAfterFix.mean, 2)} |`);
  }
  p('');

  const tg = chartSim.contenders.TraceGuard;
  const perfect = chartSim.contenders['Perfect tool on day 29'];
  p('**Reading it.**', '');
  p(`- The "Perfect tool on day 29" row is the floor: a tool that sees the true state and is fixed perfectly still faces new events on days 29 and 30. Its findings (${f(perfect.highPerAudit.mean, 2)} per audit) all come from those two days.`);
  if (tg.highRightAfterFix.mean > 0) {
    p(`- TraceGuard leaves ${f(tg.highRightAfterFix.mean, 2)} high findings per project right after the fix, before any new event. A perfect tool leaves ${f(perfect.highRightAfterFix.mean, 2)}. Those are gaps the engine did not report on day 29 (see the recall table below), so they are engine defects, not timing.`);
  } else {
    p(`- TraceGuard leaves no high findings right after the fix, so its residual findings come only from events on days 29 and 30. That is the case for the live guard, which flags edits as they happen.`);
  }
  p(`- "% of audits with ≥1 high finding" saturates on bigger projects, because some new event almost always lands in the last two days. High findings per audit separates the approaches better there.`, '');

  p('## All sizes', '');
  p('| Size | Seeds | Approach | Audits with ≥1 high | High per audit, mean (range) | Left right after fix, mean |', '|---|---|---|---|---|---|');
  for (const s of sims) {
    for (const n of all) {
      const c = s.contenders[n];
      p(`| ${s.size} | ${s.seeds} | ${n} | ${pct(c.pctAuditsWithHigh)} | ${f(c.highPerAudit.mean, 2)} (${c.highPerAudit.min}–${c.highPerAudit.max}) | ${f(c.highRightAfterFix.mean, 2)} |`);
    }
  }
  p('', `True high-severity findings on day 29, per project: ${sims.map((s) => `size ${s.size}: ${f(s.day29TrueHighPerProject.mean, 1)} (${s.day29TrueHighPerProject.min}–${s.day29TrueHighPerProject.max})`).join('; ')}.`, '');

  p('## Recall and precision per gap type on day 29', '');
  p(`Against the oracle on day 29, pooled over all ${sims.reduce((a, s) => a + s.seeds, 0)} runs. A finding matches when type, issue and related test agree (severity is not compared). The week-old matrix is scored against day 29 too, which is what makes it stale.`, '');
  const pooled = {};
  for (const n of main) {
    pooled[n] = {};
    for (const s of sims) {
      for (const [t, v] of Object.entries(s.contenders[n].day29)) {
        const o = (pooled[n][t] ??= { tp: 0, fp: 0, fn: 0, sevDiff: 0 });
        o.tp += v.tp; o.fp += v.fp; o.fn += v.fn; o.sevDiff = (o.sevDiff ?? 0) + (v.sevDiff ?? 0);
      }
    }
  }
  const types = Object.keys(pooled[main[0]]);
  p('| Gap type | True findings | ' + main.map((n) => `${n} recall / precision`).join(' | ') + ' |', '|---|---|' + main.map(() => '---').join('|') + '|');
  for (const t of types) {
    const truth = pooled[main[0]][t].tp + pooled[main[0]][t].fn;
    const cells = main.map((n) => {
      const v = pooled[n][t];
      const rec = v.tp + v.fn ? `${f((100 * v.tp) / (v.tp + v.fn))}%` : 'n/a';
      const pre = v.tp + v.fp ? `${f((100 * v.tp) / (v.tp + v.fp))}%` : 'not reported';
      return `${rec} / ${pre}`;
    });
    p(`| ${t} | ${truth} | ${cells.join(' | ')} |`);
  }
  p('');
  const sevTypes = types.filter((t) => pooled.TraceGuard[t].sevDiff > 0);
  if (sevTypes.length) {
    p(`TraceGuard gives a different severity from the oracle on ${sevTypes.map((t) => `${pooled.TraceGuard[t].sevDiff} of ${pooled.TraceGuard[t].tp} matched ${t}`).join(', ')}. The team still fixes them, so this does not change the audit numbers, but it can change the audit-ready verdict the page shows.`, '');
  }
  const tgMiss = types.filter((t) => pooled.TraceGuard[t].fn > 0 || pooled.TraceGuard[t].fp > 0);
  if (tgMiss.length) {
    p(`TraceGuard disagrees with the oracle on: ${tgMiss.map((t) => `${t} (${pooled.TraceGuard[t].fn} missed, ${pooled.TraceGuard[t].fp} extra)`).join(', ')}. The simulation includes the traps the brief names: unrelated labels and comments on passing tests, and tests closed as "Won't do" with no result.`, '');
  } else {
    p('TraceGuard agrees with the oracle on every gap, including the traps the brief names (unrelated labels and comments on passing tests, tests closed as "Won\'t do").', '');
  }

  p('## Guardrail corpus', '');
  const g = res.guardrail;
  if (g.skipped) {
    p(`Not run: ${g.skipped} The corpus is ready in \`bench/edits.json\` (${g.n} labelled edits).`, '');
  } else {
    p(`\`bench/edits.json\`: ${g.n} before/after requirement edits in the insulin-pump domain (${g.substantive} substantive, ${g.editorial} editorial), run through \`classifyEdit\`.`, '');
    p(`- **Substantive edits in the number, unit, comparator, modal, negation and logic groups forced substantive: ${g.ruleGroupSubstantive.forced} of ${g.ruleGroupSubstantive.n} (${pct(g.ruleGroupSubstantive.pctForced)}).**${g.ruleGroupMisses.length ? ' Missed: ' + g.ruleGroupMisses.map((m) => `${m.id} "${m.before}" → "${m.after}"`).join('; ') + '.' : ''}`);
    p(`- **Editorial edits left eligible for an editorial decision: ${g.editorialEligible.eligible} of ${g.editorialEligible.n} (${pct(g.editorialEligible.pctEligible)}).** The others are forced substantive, the safe direction:`);
    for (const m of g.editorialForced) p(`  - ${m.id} (${m.category}) "${m.before}" → "${m.after}": ${m.reasons.join('; ')}`);
    p(`- **Semantic substantive edits the guardrail does not catch (${g.semanticNotCaught.length} of ${g.semanticNotCaught.length + g.semanticCaught.length}), left to the agent's judgment plus human confirmation:**`);
    for (const m of g.semanticNotCaught) p(`  - ${m.id} "${m.before}" → "${m.after}"`);
    if (g.semanticCaught.length) p(`- Semantic edits caught anyway because they also changed a rule word: ${g.semanticCaught.map((m) => m.id).join(', ')}.`);
    p('', '| Category | Edits | Labelled substantive | Forced substantive | Left eligible | Trivial |', '|---|---|---|---|---|---|');
    for (const [cat, c] of Object.entries(g.byCategory)) p(`| ${cat} | ${c.n} | ${c.substantive} | ${c.forced} | ${c.eligible} | ${c.trivial} |`);
    p('');
  }

  p('## Determinism', '');
  const d = res.determinism;
  p(`\`analyse\` run ${d.runs} times on the same ${d.issues} issues in shuffled order: **${d.pass ? 'PASS' : 'FAIL'}**, ${d.distinctHashes} distinct SHA-256 output hash${d.distinctHashes === 1 ? '' : 'es'}.${d.pass ? '' : ` Parts of the output that depend on input order: ${d.unstableParts.join(', ')}.`}`, '');

  p('## Engine speed', '');
  const sp = res.speed;
  p(`\`analyse\` only (already-normalised issues), median of ${sp.reps} runs after one warm-up. Node ${sp.node}, ${sp.platform}, ${sp.cpu}, ${sp.cores} cores. Timings vary by machine and run.`, '');
  p('| Issues | Median | Min | Max |', '|---|---|---|---|');
  for (const r of sp.rows) p(`| ${r.issues} | ${r.medianMs} ms | ${r.minMs} ms | ${r.maxMs} ms |`);
  p('', 'Inside Forge, fetching issues and changelogs from Jira takes far longer than this; the engine is not the bottleneck.', '');

  p('## Method', '');
  const sim = res.config.sim;
  p(`**World.** R requirements (sizes ${sims.map((s) => s.size).join(', ')}), ${sim.testsPerRequirement.join('–')} tests each, about R×${sim.risksPerRequirement} risks with ${sim.controlsPerRisk.join('–')} controlling requirements each. ${sim.safetyShare * 100}% of requirements are safety-critical and ${sim.criticalRiskShare * 100}% of risks critical. At the start every requirement was last edited before its tests passed, and every risk is controlled by a verified requirement.`, '');
  p(`**Timeline.** ${sim.days} days of events from a seeded generator (mulberry32). Draws are keyed by seed, day, issue and event kind, so every approach sees exactly the same events on every issue they share. Daily rates:`, '');
  p('| Event | Rate |', '|---|---|');
  const rateText = {
    substantiveEdit: 'Substantive requirement edit (summary or description)|per requirement',
    editorialEdit: 'Editorial requirement edit|per requirement',
    testRerun: 'Test re-run|per test',
    rerunFails: 'Share of re-runs that fail|',
    wontDo: 'Test closed as "Won\'t do", result labels unchanged|per test',
    noise: 'Unrelated label or comment on a test (noise)|per test',
    newRequirement: 'New requirement with no test|per project, × R/100',
    newRisk: 'New risk with no control|per project, × R/100',
    linkRemoved: 'Link removed|per link',
    newUnrunTest: 'New test written but not yet run (not in the brief; see caveats)|per requirement',
  };
  for (const [k, v] of Object.entries(sim.rates)) {
    const [label, per] = (rateText[k] ?? `${k}|`).split('|');
    p(`| ${label} | ${(v * 100).toFixed(1)}%${per ? ' ' + per : ''} |`);
  }
  p('');
  p(`**The team's loop**, identical for every approach: at the start of day ${sim.reportDay} the team fixes everything its tool reports, perfectly. A failed or un-run test is re-run and passes; a requirement with no test gets a new passing test; stale evidence gets an editorial decision if the latest edit was editorial, otherwise its tests are re-run and pass; an unmitigated risk gets a new controlling requirement with a passing test; an unverified control has its tests re-run. Events continue through day ${sim.days}, then the auditor looks.`, '');
  p('**Approaches.**', '');
  p('- **TraceGuard**: the world is turned into raw Jira API JSON (fields, labels, links, changelog histories with timestamps, the verification property), then `normaliseIssue` and `analyse` run on it, exactly as the app does. So normalisation is tested too.');
  p('- **Naive link coverage** (the common coverage rule): on the same raw JSON, a requirement is covered if any linked test has `result-pass` or a Done status. It reports only "no passing test" and "failed test"; a risk is covered if it is linked to any requirement.');
  p(`- **Week-old perfect matrix**: the oracle's own gap list, built at the start of day ${sim.weekOldDay} (a perfect spreadsheet made a week before the audit) and fixed on day ${sim.reportDay}.`);
  p(`- References, not contenders: **Perfect tool on day ${sim.reportDay}** (the oracle's list on the day the team acts: the best any tool can do without a live guard) and **No fixing**.`, '');
  p('**Oracle.** `bench/lib/oracle.mjs` is written from the rules in the brief (Appendix B1), not by importing `gaps.js`, and runs on the simulation\'s true state (the real edit times and real test results), not on Jira JSON. A closed status is never a pass; stale evidence compares the last spec edit with the newest real pass; un-run tests are high when the requirement has no pass; stale evidence is high on safety-critical requirements.', '');

  p('## Caveats', '');
  p('- This is a simulation. The world, the event rates and the oracle are ours. The rates are assumptions, printed above and in `bench/config.mjs`; change them and re-run.');
  p('- Fixing is assumed perfect for every approach: every re-run passes, and every edit is classified editorial or substantive correctly. In real life the guardrail, the agent and a human make that call, and they can be wrong.');
  p('- The comparison measures what each approach *shows*. A team with the naive rule could still find stale evidence by hand; the benchmark assumes it fixes only what its tool shows.');
  p('- The naive rule is a generic rule we wrote. It does not describe any real product.');
  p('- One event type is not in the brief: a new test written but not yet run (0.5% per requirement per day). Without it no test is ever un-run, and the "Won\'t do" trap could never fire. Set `newUnrunTest: 0` in `bench/config.mjs` for the brief\'s exact rates.');
  p('- The guardrail corpus is author-written, n is about 60, and it tests the guardrail, not the world.');
  p(`- Severity: matching ignores severity, but the audit counts severity as the oracle assigns it.`);
  p('');
  await writeFile(join(outDir, 'RESULTS.md'), L.join('\n'));
}

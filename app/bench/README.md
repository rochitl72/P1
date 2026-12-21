# TraceBench

A reproducible benchmark for TraceGuard. Pure Node, seeded, no dependencies, no network.

```
cd app
npm run bench            # full run: 200 seeds x 25 and 100 requirements, 50 seeds x 400 (about 20 s)
npm run bench -- --quick # a tenth of the seeds, for development
```

Results land in `results/`: `RESULTS.md` (method, tables, caveats), `results.json` (every number),
`chart.svg` and `chart-highs.svg`. Everything except the timings is identical on every run of the same code.
The command exits 1 if the determinism check fails.

| File | What it does |
|---|---|
| `config.mjs` | Every rate and size. Printed in RESULTS.md. |
| `lib/rng.mjs` | mulberry32, keyed per (seed, day, issue, event) so all approaches see the same events. |
| `lib/world.mjs` | The simulated project: truth (real edits, real results) plus what Jira stores (labels, status, changelog). |
| `lib/jiraJson.mjs` | World -> raw Jira search JSON with changelog and the verification property. |
| `lib/oracle.mjs` | The auditor, written from the brief's Appendix B1 rules, independent of `src/lib/gaps.js`. |
| `lib/contenders.mjs` | TraceGuard (normaliseIssue + analyse), the naive coverage rule, the week-old perfect matrix. |
| `lib/fix.mjs` | The team's day-29 loop, identical for every approach. |
| `lib/engine.mjs` | Loads the real engine from `src/lib` (read-only). |
| `lib/guardrail.mjs`, `edits.json` | The guardrail corpus: labelled before/after edits run through `classifyEdit`. |
| `lib/checks.mjs` | Determinism (1,000 shuffled runs, SHA-256) and engine speed. |
| `lib/report.mjs` | Writes RESULTS.md and the charts from results.json. |

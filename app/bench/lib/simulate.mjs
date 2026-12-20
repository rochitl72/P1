// One seeded run: build the world, run 30 days, let each contender's team fix what it sees on
// day 29, then let the auditor (oracle) look at the end of day 30.

import { SIM } from '../config.mjs';
import { createWorld, runDay, cloneWorld, at } from './world.mjs';
import { oracle } from './oracle.mjs';
import { applyFixes } from './fix.mjs';

export const GAP_TYPES = ['REQ_NO_TEST', 'TEST_FAILED', 'TEST_NOT_RUN', 'STALE_EVIDENCE', 'RISK_UNMITIGATED', 'RISK_CONTROL_UNVERIFIED', 'ORPHAN_TEST'];
const id = (g) => `${g.type}|${g.issueKey}|${g.relatedKey ?? ''}`;
const highs = (gaps) => gaps.filter((g) => g.severity === 'high').length;

/**
 * contenders: [{ name, run: (world) => gaps, day: 'report' | 'weekOld' }]
 */
export function runSeed(seed, size, contenders) {
  const world = createWorld(seed, size);
  let weekOldWorld = null;
  for (let d = 1; d < SIM.reportDay; d++) {
    if (d === SIM.weekOldDay) weekOldWorld = cloneWorld(world);
    runDay(world, d);
  }
  const truth = oracle(world);
  const truthIds = new Set(truth.map(id));
  const truthSev = new Map(truth.map((g) => [id(g), g.severity]));
  const out = { seed, size, truthHigh: highs(truth), contenders: {} };

  for (const c of contenders) {
    const reported = c.day === 'weekOld' ? c.run(weekOldWorld) : c.run(world);
    // Precision / recall against the truth on day 29 (the day the team acts).
    const perType = {};
    for (const t of GAP_TYPES) perType[t] = { tp: 0, fp: 0, fn: 0, sevDiff: 0 };
    const repIds = new Set();
    for (const g of reported) {
      if (repIds.has(id(g))) continue;
      repIds.add(id(g));
      if (!perType[g.type]) perType[g.type] = { tp: 0, fp: 0, fn: 0, sevDiff: 0 };
      if (truthIds.has(id(g))) {
        perType[g.type].tp++;
        if (truthSev.get(id(g)) !== g.severity) perType[g.type].sevDiff++;
      }
      else perType[g.type].fp++;
    }
    for (const g of truth) if (!repIds.has(id(g))) perType[g.type].fn++;

    const w = cloneWorld(world);
    applyFixes(w, reported, at(SIM.reportDay, 0));
    const afterFix = oracle(w);
    for (let d = SIM.reportDay; d <= SIM.days; d++) runDay(w, d);
    const audit = oracle(w);
    const auditHighTypes = {};
    for (const g of audit) if (g.severity === 'high') auditHighTypes[g.type] = (auditHighTypes[g.type] || 0) + 1;
    out.contenders[c.name] = {
      reported: repIds.size,
      perType,
      highAfterFix: highs(afterFix),
      auditHigh: highs(audit),
      auditHighTypes,
    };
  }
  return out;
}

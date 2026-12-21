// Every knob of the TraceBench simulation lives here and is printed in RESULTS.md.

export const SIM = {
  days: 30, // events run on days 1..30; the auditor looks at the end of day 30
  reportDay: 29, // the team runs its tool at the start of this day and fixes everything it reports
  weekOldDay: 22, // the "week-old perfect matrix" is built at the start of this day
  safetyShare: 0.4, // share of requirements that are safety-critical
  criticalRiskShare: 0.3, // share of risks that are critical
  testsPerRequirement: [1, 2], // uniform choice
  risksPerRequirement: 0.5, // about R/2 risks
  controlsPerRisk: [1, 3], // uniform integer in range
  rates: {
    substantiveEdit: 0.01, // per requirement per day
    editorialEdit: 0.01, // per requirement per day
    testRerun: 0.03, // per test per day
    rerunFails: 0.1, // share of re-runs that fail
    wontDo: 0.002, // per test per day: closed as "Won't do", result labels unchanged
    noise: 0.01, // per test per day: unrelated label or comment
    newRequirement: 0.05, // per project per day, times R/100
    newRisk: 0.03, // per project per day, times R/100
    linkRemoved: 0.001, // per link per day
    // Not in the brief: a new test is written for a requirement but not run yet. Without it no test is
    // ever un-run, so the "Won't do" trap could never fire. Set to 0 for the brief's exact rates.
    newUnrunTest: 0.005, // per requirement per day
  },
};

export const RUNS = [
  { size: 25, seeds: 200 },
  { size: 100, seeds: 200 },
  { size: 400, seeds: 50 },
];

export const QUICK_RUNS = [
  { size: 25, seeds: 20 },
  { size: 100, seeds: 20 },
  { size: 400, seeds: 5 },
];

// Day 0 of the simulation (only used to make realistic Jira timestamps).
export const EPOCH = Date.parse('2026-11-01T00:00:00Z');
export const DAY = 86_400_000;
export const FIX_KEY_OFFSET = 100_000; // issues the team creates while fixing get keys from here up
export const PROJECT = 'SIM';

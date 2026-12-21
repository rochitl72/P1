/**
 * Demo dataset: "InsulinPump v2", a fictional insulin-dosing controller app.
 *
 * The safety concepts (max bolus, max IOB, max basal multipliers, low-glucose
 * suspend, stale CGM data, pump connection loss) are modelled on the publicly
 * documented safety limits of the open-source AndroidAPS (AGPL-3.0) and
 * OpenAPS oref0 (MIT) projects. No code or text is copied from them; numbers are
 * illustrative only. Not for medical use.
 *
 * Deliberate gaps for TraceGuard to find (see expect below):
 *   - R-19, R-20, R-21 have no linked test                 (REQ_NO_TEST x3)
 *   - T-07 failed                                           (TEST_FAILED)
 *   - T-15 has never been run                               (TEST_NOT_RUN)
 *   - R-05 is edited after its test passed                  (STALE_EVIDENCE)
 *   - K-08, K-09 have no risk control                       (RISK_UNMITIGATED x2)
 *   - K-07 (only R-20, untested) and K-05 (R-07, failed)  (RISK_CONTROL_UNVERIFIED x2)
 *   - T-19 is not linked to any requirement                 (ORPHAN_TEST)
 */

export const PROJECT = { key: 'IPUMP', name: 'InsulinPump v2' };

export const REQUIREMENTS = [
  ['R-01', 'Bolus calculator shall never recommend a bolus above the configured Max Bolus', 'safety'],
  ['R-02', 'Max Bolus hard limit shall depend on patient profile (child, teen, adult, insulin-resistant)', 'safety'],
  ['R-03', 'Closed loop shall not command insulin that would push IOB above Max IOB', 'safety'],
  ['R-04', 'Temporary basal rate shall not exceed 3x the highest scheduled daily basal', 'safety'],
  ['R-05', 'Temporary basal rate shall not exceed 4x the current scheduled basal', 'safety'],
  ['R-06', 'Insulin delivery shall be suspended when predicted glucose falls below the low-glucose threshold', 'safety'],
  ['R-07', 'Closed loop shall fall back to scheduled basal when CGM data is older than 12 minutes', 'safety'],
  ['R-08', 'App shall alert the user when the pump connection is lost for more than 15 minutes', 'safety'],
  ['R-09', 'Every dosing command shall be written to a tamper-evident audit log', ''],
  ['R-10', 'Bolus entry shall require a confirmation step showing units and IOB', 'safety'],
  ['R-11', 'Carb ratio and insulin sensitivity shall be validated within plausible ranges on entry', 'safety'],
  ['R-12', 'Glucose target range shall be constrained to 72-180 mg/dL', ''],
  ['R-13', 'App shall show active insulin (IOB) and carbs (COB) on the home sreen', ''],
  ['R-14', 'Duplicate bolus commands within 3 minutes shall be blocked', 'safety'],
  ['R-15', 'Units shall be displayed consistently in mg/dL or mmol/L per user setting', ''],
  ['R-16', 'App shall refuse to enter closed loop until objectives (onboarding) are completed', 'safety'],
  ['R-17', 'Pump reservoir and battery levels shall raise warnings at configurable thresholds', ''],
  ['R-18', 'Profile changes shall require re-authentication', ''],
  ['R-19', 'Super micro bolus shall be disabled when the CGM source is not trusted', 'safety'],
  ['R-20', 'Remote bolus commands via SMS shall require a one-time passcode', 'safety'],
  ['R-21', 'App shall export a treatment report for clinicians as PDF', ''],
  ['R-22', 'Low battery on the phone shall trigger a hand-off warning before the loop stops', ''],
];

// [id, summary, requirement ids it verifies, result: 'pass' | 'fail' | 'none']
export const TESTS = [
  ['T-01', 'Verify bolus calculator caps output at Max Bolus (boundary values)', ['R-01'], 'pass'],
  ['T-02', 'Verify Max Bolus hard limits for each patient profile', ['R-02'], 'pass'],
  ['T-03', 'Simulate closed loop at Max IOB and confirm no additional insulin', ['R-03'], 'pass'],
  ['T-04', 'Temp basal limited to 3x max daily basal', ['R-04'], 'pass'],
  ['T-05', 'Temp basal limited to 4x current basal', ['R-05'], 'pass'],
  ['T-06', 'Predicted low triggers zero temp basal (suspend)', ['R-06'], 'pass'],
  ['T-07', 'Stale CGM (13 min) falls back to scheduled basal', ['R-07'], 'fail'],
  ['T-08', 'Pump disconnect alert fires after 15 minutes', ['R-08'], 'pass'],
  ['T-09', 'Audit log hash chain detects edited record', ['R-09'], 'pass'],
  ['T-10', 'Bolus confirmation dialog shows units and IOB', ['R-10'], 'pass'],
  ['T-11', 'Reject out-of-range carb ratio and ISF values', ['R-11'], 'pass'],
  ['T-12', 'Target range rejects 60 and 200 mg/dL', ['R-12'], 'pass'],
  ['T-13', 'Home screen IOB/COB values match calculation engine', ['R-13'], 'pass'],
  ['T-14', 'Second bolus within 3 minutes is blocked', ['R-14'], 'pass'],
  ['T-15', 'mg/dL and mmol/L switch updates every screen', ['R-15'], 'none'],
  ['T-16', 'Closed loop locked until objectives complete', ['R-16'], 'pass'],
  ['T-17', 'Reservoir and battery warnings at thresholds', ['R-17'], 'pass'],
  ['T-18', 'Profile change prompts for PIN', ['R-18'], 'pass'],
  ['T-19', 'Legacy smoke test: app launches on Android 10', [], 'pass'],
  ['T-20', 'Phone battery 15% shows loop hand-off warning', ['R-22'], 'pass'],
];

// [id, hazardous situation, severity, controlling requirement ids]
export const RISKS = [
  ['K-01', 'Overdose: bolus calculator suggests excessive insulin', 'critical', ['R-01', 'R-02', 'R-10']],
  ['K-02', 'Insulin stacking from repeated closed-loop corrections leads to hypoglycaemia', 'critical', ['R-03', 'R-14']],
  ['K-03', 'Runaway temp basal after faulty sensor reading', 'critical', ['R-04', 'R-05']],
  ['K-04', 'Delivery continues during falling glucose', 'critical', ['R-06']],
  ['K-05', 'Dosing decisions based on stale CGM data', 'serious', ['R-07']],
  ['K-06', 'Missed doses go unnoticed after pump disconnects', 'serious', ['R-08', 'R-17']],
  ['K-07', 'Unauthorised remote bolus via SMS', 'critical', ['R-20']],
  ['K-08', 'Wrong unit (mmol/L vs mg/dL) leads to dosing error', 'serious', []],
  ['K-09', 'Phone OS kills the app in background and the loop silently stops', 'serious', []],
  ['K-10', 'Inexperienced user enables closed loop without training', 'serious', ['R-16']],
];

/**
 * Requirement descriptions (what the change-impact review compares against test steps).
 * The R-13 summary typo ("sreen") is deliberate: fixing it is the editorial-change demo.
 */
export const REQ_DESCRIPTIONS = {
  'R-01': 'Max Bolus default for the Adult profile is 10 U. The bolus calculator shall cap any recommendation at Max Bolus and show a warning when it does.',
  'R-05': 'Temporary basal rate shall not exceed 4x the current scheduled basal rate.',
  'R-13': 'The home screen shall show active insulin (IOB) and carbs on board (COB) as computed by the calculation engine.',
};

/** Test steps for tests whose boundaries the change-impact review should reason about. */
export const TEST_STEPS = {
  'T-01': '1. Profile Adult, Max Bolus 10 U. 2. Request 9.9 U → recommended 9.9 U. 3. Request 10.0 U → 10.0 U. 4. Request 10.1 U → capped at 10.0 U, warning shown.',
  'T-05': '1. Scheduled basal 0.40 U/h. 2. Request temp basal 1.70 U/h → capped at 1.60 U/h.',
  'T-07': 'Last run: FAILED. Loop kept using the 13-minute-old reading for one cycle.',
  'T-13': 'Compare home screen IOB/COB with calculation engine output for 5 scenarios.',
};

/** Requirements edited after their tests pass, to produce stale evidence. */
export const STALE_EDITS = [
  ['R-05', 'Temporary basal rate shall not exceed 4x the current scheduled basal, rounded down to pump increments'],
];

export const EXPECTED = {
  REQ_NO_TEST: 3,
  TEST_FAILED: 1,
  TEST_NOT_RUN: 1,
  STALE_EVIDENCE: 1,
  RISK_UNMITIGATED: 2,
  RISK_CONTROL_UNVERIFIED: 2,
  ORPHAN_TEST: 1,
};

/** Gaps by severity: T-15 (not run, no pass) and R-05 (stale, safety-critical) are high. */
export const EXPECTED_SEVERITY = { high: 10, medium: 0, low: 1 };

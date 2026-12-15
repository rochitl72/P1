# TraceGuard: plan

Atlassian Codegeist 2026 entry. Deadline: **Tue 22 Dec 2026, 12:00 PM PT = Wed 23 Dec, 1:30 AM IST**. Aim to submit on the evening of 22 Dec IST.

- Category: **Apps for Specialized Industries** (medtech)
- Bonus: **Best Agents** (`rovo:agent` + `action` modules). Stretch: **Best app with Atlassian MCP** (`rovo:mcp`), Teamwork Graph owner lookup.
- Full research and ranking of ideas: the "Codegeist 2026 win plan" doc in the Claude project.

## Pitch

Regulated teams spend weeks before every audit proving that each requirement was tested and each risk mitigated. TraceGuard keeps that proof live inside Jira and Confluence, and its Rovo agent tells you what is missing and fixes it with you.

User: QA and regulatory leads at medical-device software companies (IEC 62304, ISO 13485, ISO 14971). Also fits automotive (ISO 26262, ASPICE).

## What it does

| Piece | Forge module | Status |
|---|---|---|
| Gap engine (plain code, no AI): requirement without test, failed / not-run test, stale evidence, unmitigated risk, unverified risk control, orphan test | `src/lib/gaps.js` | done, unit-tested |
| Rovo agent "TraceGuard Auditor" | `rovo:agent` | done |
| Actions: get-audit-readiness, get-requirement-trace, create-missing-test, link-risk-control, record-test-result, publish-evidence-page | `action` | done |
| Traceability matrix page (gaps, matrix, risk controls, evidence pack tabs) | `jira:projectPage` (UI Kit) | done |
| Trace panel on every issue | `jira:issuePanel` (UI Kit) | done |
| Demo loader (InsulinPump v2 dataset) | `jira:adminPage` (UI Kit) | done |
| Confluence evidence page (verdict, gaps, matrix, risks, sign-off) | Confluence v2 REST | done |
| MCP server exposing the same actions | `rovo:mcp` | stretch |
| Teamwork Graph: owner/team of each gap | TWG API | stretch |

## Data model (works on any Jira project)

TraceGuard reads labels, so no custom issue types or fields are needed:

- `requirement`, `test`, `risk` mark the role of an issue. `safety-critical` flags safety requirements.
- Tests: `result-pass` / `result-fail` (or a Done status counts as pass). No label = not run.
- Risks: `severity-critical` / `severity-serious` etc.
- Trace links: any Jira issue link (the demo uses "Relates") between a test or risk and a requirement.
- Stale evidence: requirement summary/description changed (from the changelog) after the linked test's last result change.

## Demo data

"InsulinPump v2" (project key `IPUMP`), a fictional insulin-dosing controller. Safety concepts (max bolus, max IOB, temp basal multipliers, low-glucose suspend, stale CGM fallback, pump disconnect alerts) are modelled on public docs of open-source AndroidAPS (AGPL-3.0) and OpenAPS oref0 (MIT). No code or text is copied. 22 requirements, 20 tests, 10 risks, with planned gaps: 3 untested requirements, 1 failed test, 1 not-run test, 1 stale requirement, 2 unmitigated risks, 2 unverified risk controls, 1 orphan test.

## Day plan

| Day | Date | Work |
|---|---|---|
| 1 | 14 Dec | Dev site, Forge CLI, plan |
| 2 | 15 Dec | App code, gap engine + tests, agent, UI, demo loader. Register, deploy, install, seed |
| 3 | 16 Dec | End-to-end test of agent on dev site, prompt tuning, fix bugs |
| 4 | 17 Dec | UI polish, empty states, settings for custom labels |
| 5 | 18 Dec | Stretch: `rovo:mcp`, Teamwork Graph owner lookup |
| 6 | 19 Dec | Deploy to production, installation link, test on a second clean site |
| 7 | 20-21 Dec | README, Devpost text, video script, record video |
| 8 | 22 Dec | Upload video, submit by evening IST |

## Video outline (about 4 minutes)

1. 0:00 Problem: audit coming, QA lead buried in spreadsheets.
2. 0:30 TraceGuard page: 68% coverage, high gaps.
3. 1:15 Ask the Rovo agent "Are we audit ready?"; it explains gaps with IEC 62304 clauses; creates a missing test after confirmation.
4. 2:30 One-click evidence page in Confluence.
5. 3:15 Architecture: Forge, runs on Atlassian, no data leaves, deterministic engine + agent.
6. 3:45 Impact and audience.

<!--
Claims gate: each section or bullet marked "gate: X" describes a final-push step.
Before this README is merged for submission, delete any marked item whose step
was cut or not seen working on the site, then delete these comments.
Numbers in {{braces}} come from the submitted commit (manifest.yml, npm test)
or app/bench/results/results.json.
-->

# TraceGuard

**Audit-ready every day: a Rovo agent and a deterministic engine that keep medical-device traceability live in Jira, review every risky change, and publish reproducible evidence to Confluence.**

Built on Atlassian Forge for Codegeist 2026. Category: Apps for Specialized Industries. Bonus entries: Best app with Atlassian MCP, Best Agents.

## Why

FDA's analysis of 3,140 device recalls (1992 to 1998) found 242 were due to software, and 79% of those came from defects introduced by changes made after release ([FDA, General Principles of Software Validation, section 2.4](https://www.fda.gov/media/73141/download)). Medical-device software teams must prove that every requirement was verified and every risk has a verified control (IEC 62304, ISO 14971, ISO 13485). That proof usually lives in a spreadsheet that is out of date the day it is finished. TraceGuard computes it live from Jira and watches every change.

## What it does

- **Gap engine** (deterministic code, no AI). Seven gap types: requirement with no test, failed test, test not run, stale evidence (requirement changed after its test passed), unmitigated risk, risk control with no passing test, orphan test. Safety-critical items sort first and every gap cites a clause.
- **No false passes.** Only `result-pass` (or a structured verification record) counts as a pass; a test closed as Done or "Won't do" does not. Set `config.doneCountsAsPass` to restore the old behaviour. An empty placeholder test cannot make a project look audit-ready. <!-- gate: 1.3a, 1.3c -->
- **Risk acceptability (ISO 14971).** A risk labelled `risk-acceptable` with no controls is listed as accepted, not as a gap. Record the rationale in your risk management file. The agent never applies this label. <!-- gate: 1.3d -->
- **Live guard.** A Jira trigger flags evidence as stale (`needs-reverification` label and a comment) when a tested requirement is edited.
- **Change-impact review.** The TraceGuard Auditor judges whether an edit is editorial or substantive and names the tests and boundary values to re-run. A code guardrail (`src/lib/impact.js`) refuses an editorial waiver for any change to a number, unit, limit, obligation word, negation or condition. A named person confirms every decision, and the decision is stored with their account ID. <!-- gate: 2.1 -->
- **Verification records.** Test results carry tester, build and date as the `traceguard-verification` issue property, searchable in JQL: `tgResult = pass AND tgBuild ~ "2.1.0"`. <!-- gate: 2.2 -->
- **Evidence pack.** One Confluence page per release, updated in place so page history is the audit trail. It shows who generated it, the engine version and a SHA-256 hash of the input data: re-run on the same data and the hash and verdict match. The sign-off table is a generated record, not an electronic signature. <!-- gate: 2.3 -->
- **Release gate.** The workflow validator "TraceGuard: requirement must be verified" blocks closing a requirement with high gaps (company-managed projects). <!-- gate: 2.5 -->
- **Project page, issue panel and setup page** (UI Kit), with Fix with Rovo on every gap.

## Trust rules

1. **Facts from code.** The engine computes the verdict, coverage and gap list. Rovo explains, judges advisory questions and proposes. It never sets the verdict.
2. **Code limits the AI.** Any AI-assisted decision that would improve the verdict passes a deterministic guardrail, needs an explicit yes, and records who said yes.
3. **Over MCP, nothing can make a project look more compliant than it is.** Recording results, linking risk controls and recording impact waivers happen only in Rovo chat, behind Rovo's confirm card. <!-- gate: 2.4 -->
4. **Data stays on Atlassian.** No external services, remote endpoints or egress.
5. **Checks cost zero Rovo credits.** The page, issue panel, live guard, scheduled snapshot, validator and evidence pack use no AI. Only conversations with the agent use the customer's Rovo credits.

## Rovo agent, skill and MCP

The **TraceGuard Auditor** (`rovo:agent`) has {{n_actions}} actions:

| Action | What it does | Rovo | MCP |
| --- | --- | --- | --- |
| get-audit-readiness | Verdict, coverage and gaps for a project | yes | yes |
| get-requirement-trace | The chain for one issue | yes | yes |
| get-change-impact | Latest edit, guardrail result, linked tests and risks | yes | yes |
| create-missing-test | Creates and links a test (does not raise coverage on its own) | yes | yes |
| publish-evidence-page | Publishes or updates the release evidence page | yes | yes |
| record-test-result | Records a result with build and tester | yes | no |
| link-risk-control | Links a requirement as a risk control | yes | no |
| record-impact-decision | Records an editorial or substantive decision | yes | no |
<!-- gate: 2.1, 2.4 (table rows for get-change-impact and record-impact-decision need 2.1) -->

**MCP.** The `rovo:mcp` module exposes the five tools marked above. To connect a third-party client, follow Atlassian's "Connect tools to third-party AI clients" steps in the [rovo:mcp docs](https://developer.atlassian.com/platform/forge/manifest-reference/modules/rovo-mcp/). Third-party clients for Forge MCP are a Preview feature. <!-- gate: 2.4 -->

**Skill.** `app/skills/traceguard-audit-review/SKILL.md` is a `rovo:skill`, and the same file is published at `skills/traceguard/SKILL.md` for any agent connected to the TraceGuard MCP tools. <!-- gate: 2.4 -->

## TraceBench <!-- gate: Phase 3 -->

A seeded, reproducible benchmark: `cd app && npm run bench`. It simulates {{runs}} thirty-day projects in which teams fix whatever their tool reports, then lets an independent oracle audit them. Audits with at least one high-severity finding: week-old perfect matrix {{week_old}}%, naive link coverage {{naive}}%, TraceGuard {{traceguard}}%. It also tests the guardrail on an author-written corpus of {{guard_n_total}} edits and checks that output is identical across shuffled input. Method, assumptions and caveats: [app/bench/results/RESULTS.md](app/bench/results/RESULTS.md).

## Try it

See [TESTING.md](TESTING.md) for the 10-minute judge walkthrough, or:

1. Install from the installation link (Jira and Confluence).
2. Jira → Settings → Apps → **TraceGuard setup** → **Load demo data**. This creates project IPUMP, a fictional insulin-pump project.
3. Open IPUMP → **TraceGuard** in the sidebar, or open Rovo chat and pick **TraceGuard Auditor**.

## Use it on your own project

Label issues `requirement`, `test` or `risk`. Link tests and risks to requirements. Record results with `result-pass` / `result-fail` labels, or ask the agent to record them. Optional labels: `safety-critical` on requirements, `risk-acceptable` on risks you have judged acceptable. No custom fields or issue types are needed.

## Limitations

- Not a QMS and not an electronic-signature system. It does not certify compliance with any standard. See [TERMS.md](TERMS.md).
- Analyses up to 2,000 trace items per project and says so when it stops there.
- The demo's coverage trend starts with 7 days of sample history created by the loader; it is labelled on the page.
- The release gate works on company-managed projects only.
- rovo:mcp third-party clients and rovo:skill are Preview features on Atlassian's side.

## Develop

```
cd app
npm ci
npm test
forge deploy
forge install --site <your-site>.atlassian.net --product jira
forge install --site <your-site>.atlassian.net --product confluence
```

## Repo layout

```
app/
  manifest.yml        Forge modules
  src/index.js        action handlers and UI resolver
  src/lib/gaps.js     gap engine (pure functions)
  src/lib/impact.js   change-impact guardrail (pure functions)
  src/lib/normalise.js  Jira issue normalisation (pure)
  src/lib/jira.js     Jira REST helpers
  src/lib/confluence.js  evidence page rendering and publishing
  src/lib/seed*.js    InsulinPump v2 demo dataset and loader
  src/frontend/       UI Kit screens
  src/prompts/        agent prompt
  skills/             rovo:skill
  bench/              TraceBench
  test/               unit tests (node --test), {{n_tests}} tests
skills/traceguard/SKILL.md  open-source skill for MCP clients
TESTING.md            judge walkthrough
PRIVACY.md, TERMS.md
```

## Demo data credits

The fictional "InsulinPump v2" dataset borrows safety concepts from the public documentation of [AndroidAPS](https://github.com/nightscout/AndroidAPS) (AGPL-3.0) and [OpenAPS oref0](https://github.com/openaps/oref0) (MIT). No code or text from those projects is included. Numbers are illustrative. **Not for medical use.**

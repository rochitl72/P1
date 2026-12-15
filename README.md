# TraceGuard

**Audit-ready traceability for regulated teams, with a Rovo agent that finds and fixes the gaps.**

Built on Atlassian Forge for Codegeist 2026 (Apps for Specialized Industries + Best Agents).

Medical-device and automotive software teams must prove that every requirement was verified and every risk has a verified control (IEC 62304, ISO 14971, ISO 13485, ISO 26262). That proof usually lives in spreadsheets that are out of date the day they are finished. TraceGuard computes it live from Jira:

- **Gap engine** (deterministic code, no AI): requirement with no test, failed or not-run test, requirement changed after its test passed, risk with no control, risk control with no passing test, orphan test. Every finding cites the standard clause an auditor would use.
- **TraceGuard Auditor** Rovo agent: "Are we audit ready?" It explains gaps in plain language, proposes specific tests and risk controls, and creates them after you confirm.
- **Traceability matrix** project page and **trace panel** on every issue.
- **Evidence pack**: one click (or one agent request) publishes a Confluence page with verdict, gaps, matrix, risk controls and a sign-off table.
- Runs entirely on Atlassian Forge. No data leaves your Atlassian site.

## Repo layout

```
app/                Forge app
  manifest.yml      modules: rovo:agent, action x6, jira:projectPage, jira:issuePanel, jira:adminPage
  src/index.js      action handlers and UI resolver
  src/lib/gaps.js   gap engine (pure functions)
  src/lib/jira.js   Jira REST helpers
  src/lib/confluence.js  evidence page rendering and publishing
  src/lib/seed*.js  InsulinPump v2 demo dataset and loader
  src/frontend/     UI Kit screens
  src/prompts/      agent prompt
  test/             unit tests (node --test)
PLAN.md             plan and timeline
PROGRESS.md         running log, what to do next
```

## Develop

```
cd app
npm install
npm test
forge deploy
forge install --site <your-site>.atlassian.net --product jira
forge install --site <your-site>.atlassian.net --product confluence
```

Then in Jira: Settings, Apps, **TraceGuard setup**, **Load demo data**. Open project IPUMP, choose **TraceGuard** in the sidebar, or open Rovo chat and pick **TraceGuard Auditor**.

## Using it on your own project

Label issues `requirement`, `test` or `risk`, link tests and risks to requirements, and record test results with `result-pass` / `result-fail` labels (or Done status).

## Demo data credits

The fictional "InsulinPump v2" dataset borrows safety concepts from the public documentation of [AndroidAPS](https://github.com/nightscout/AndroidAPS) (AGPL-3.0) and [OpenAPS oref0](https://github.com/openaps/oref0) (MIT). No code or text from those projects is included. Numbers are illustrative. **Not for medical use.**

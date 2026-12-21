<p align="center">
  <img src="docs/assets/banner.png" alt="TraceGuard: audit-ready every day. Live medical-device traceability in Jira, guarded by a Rovo agent." width="100%">
</p>

<p align="center">
  <b>Audit-ready every day.</b> A Rovo agent and a deterministic engine keep medical-device traceability live in Jira,<br>
  judge every risky change, and publish reproducible evidence to Confluence.
</p>

<p align="center">
  <a href="https://developer.atlassian.com/platform/forge/"><img alt="Built on Atlassian Forge" src="https://img.shields.io/badge/Built%20on-Atlassian%20Forge-0052CC?logo=atlassian&logoColor=white"></a>
  <img alt="Rovo agent" src="https://img.shields.io/badge/Rovo-agent%20%C2%B7%208%20actions%20%C2%B7%20skill-6554C0">
  <img alt="Atlassian MCP" src="https://img.shields.io/badge/Atlassian%20MCP-5%20tools-14B89C">
  <img alt="Unit tests" src="https://img.shields.io/badge/unit%20tests-47%20passing-2EA44F">
  <img alt="TraceBench" src="https://img.shields.io/badge/TraceBench-reproducible-F5A524">
  <a href="LICENSE"><img alt="MIT licence" src="https://img.shields.io/badge/licence-MIT-blue"></a>
  <img alt="Codegeist 2026" src="https://img.shields.io/badge/Codegeist%202026-Specialized%20Industries-0B2147">
</p>

<p align="center">
  <a href="https://youtu.be/aqCP5LlrxWc">▶️ Video</a> ·
  <a href="#-demo">Demo</a> ·
  <a href="#-the-problem">Problem</a> ·
  <a href="#-what-traceguard-does">What it does</a> ·
  <a href="#-architecture">Architecture</a> ·
  <a href="#-tracebench-results">TraceBench</a> ·
  <a href="#-try-it-judges-start-here">Try it</a> ·
  <a href="#-devpost-write-up">Devpost write-up</a>
</p>

---

## 🎬 Demo

<p align="center">
  <a href="https://youtu.be/aqCP5LlrxWc"><img src="docs/assets/video-thumbnail.png" alt="Watch the TraceGuard demo video on YouTube" width="720"></a>
</p>

**▶️ Watch the demo video (4:28): https://youtu.be/aqCP5LlrxWc**

| | |
|---|---|
| **Category** | Apps for Specialized Industries (medical-device software: IEC 62304, ISO 14971, ISO 13485) |
| **Bonus entries** | Best Agents · Best app with Atlassian MCP |
| **Built with** | Forge, Rovo agent + actions + skill, `rovo:mcp`, Jira, Confluence, UI Kit, Forge KVS, Jira entity properties, Node.js 22 |
| **Installation link** | See the Devpost entry (Developer Console → TraceGuard → Distribution) |
| **Demo video** | [youtu.be/aqCP5LlrxWc](https://youtu.be/aqCP5LlrxWc) |
| **Judge walkthrough** | [TESTING.md](TESTING.md) (about 15 minutes) |

---

## 🚨 The problem

Medical-device software teams must prove that **every requirement was verified** and **every risk has a verified control**. That proof usually lives in a spreadsheet that is out of date the day it is finished, while the risk sits in the changes made after release.

- **79% of software recalls came from changes.** FDA's analysis of 3,140 device recalls (1992 to 1998) found 242 (7.7%) were due to software, and 192 of those (79%) were caused by defects introduced when changes were made after release. ([FDA, General Principles of Software Validation, 2002, section 2.4](https://www.fda.gov/media/73141/download))
- **One app update, Class I.** In 2024 FDA classified the recall of an insulin-pump companion app update (iOS app version 2.7) as Class I, its most serious type: the app could crash and be relaunched repeatedly, draining the pump battery. 224 injuries were reported as of 15 April 2024, and no deaths. ([FDA recall notice](https://www.fda.gov/medical-devices/medical-device-recalls/tandem-diabetes-care-inc-recalls-version-27-apple-ios-tconnect-mobile-app-used-conjunction-tslim-x2), [FDA recall database, Z-1609-2024](https://www.accessdata.fda.gov/scripts/cdrh/cfdocs/cfRES/res.cfm?ID=206914)). We make no claim about that company's process; it shows how one software change in a dosing system can reach patients.
- **Design changes are where auditors look.** In FDA's FY2019 design-control data, design changes (820.30(i)) drew the most 483 observations: 54, ahead of design validation at 51. ([FDA ORA, Design Controls, Sept 2020](https://www.fda.gov/media/142013/download))
- **Why now.** FDA's QMSR took effect on 2 February 2026 and incorporates ISO 13485:2016, and FDA's new inspection program (CP 7382.850) lists Design and Development Verification as an inspected element. ([FDA QMSR](https://www.fda.gov/quality-systems-regulation), [CP 7382.850](https://www.fda.gov/media/80195/download))

These teams already plan and test in Jira. The proof should live there too, and watch every change.

---

## ✅ What TraceGuard does

One Forge app for Jira and Confluence. It works on the labels and links teams already use: no migration, no custom fields, no custom issue types.

<table>
<tr>
<td width="25%" valign="top">

### 🔍 Detect
A **deterministic gap engine** (no AI) finds 7 kinds of gap: untested requirement, failed test, test not run, stale evidence, unmitigated risk, unverified risk control, orphan test. Each cites its IEC 62304 or ISO 14971 clause; safety-critical items come first.

</td>
<td width="25%" valign="top">

### 🧠 Judge
The **TraceGuard Auditor** (Rovo agent) reviews each change after testing: editorial or substantive, which tests and boundary values to re-run. A code guardrail forces any change to numbers, units, limits, obligation words, negations or conditions to substantive.

</td>
<td width="25%" valign="top">

### 🛡️ Guard
A Jira trigger is the **live guard**: within seconds of an edit to a tested requirement it comments and adds `needs-reverification`. A daily scheduled trigger records coverage history.

</td>
<td width="25%" valign="top">

### 📜 Prove
**Verification records** (result, build, tester, date) are Jira entity properties, searchable in JQL. The **evidence pack** is one Confluence page per release, updated in place, with provenance and a SHA-256 hash of the input.

</td>
</tr>
</table>

**No false passes.** A test closed as Done or "Won't do" is never counted as a pass, and an empty placeholder test cannot raise coverage. Risks accepted under ISO 14971 (`risk-acceptable`) are listed separately, not hidden.

On the demo project the engine reports **73% requirement coverage, 60% risk-control coverage and 11 gaps (10 high)**. After the agent creates a missing test and a person records a pass on build 2.1.0, coverage rises to **77%** (10 gaps, 9 high).

### Trust rules

1. **Facts from code.** The engine computes the verdict, coverage and gap list. Rovo explains, judges advisory questions and proposes; it never sets the verdict.
2. **Code limits the AI.** Any AI-assisted decision that would improve the verdict passes a deterministic guardrail, needs an explicit yes, and records who said yes.
3. **Over MCP, nothing can make a project look more compliant than it is.** Recording results, linking risk controls and recording change waivers happen only in Rovo chat, behind Rovo's confirm card.
4. **Data stays on Atlassian.** No external services, no remote endpoints, no AI keys, no egress.
5. **Checks cost no Rovo credits.** The page, issue panel, live guard, scheduled snapshot and evidence pack use no AI. Only conversations with the agent use the site's existing Rovo credits.

---

## 📸 Screenshots

| | |
|---|---|
| ![Project page verdict](docs/screenshots/01-page-verdict.png) **Project page:** live verdict, coverage and gaps, each with its clause and a Fix with Rovo button. | ![Traceability matrix](docs/screenshots/02-matrix.png) **Traceability matrix:** requirement → test → risk, computed from Jira links. |
| ![Issue panel](docs/screenshots/03-issue-panel.png) **Issue panel:** the trace chain for every issue, right in Jira. | ![Live guard comment](docs/screenshots/04-live-guard-comment.png) **Live guard:** an edit after a pass gets a comment and `needs-reverification` within seconds. |
| ![Rovo change review](docs/screenshots/05-rovo-change-review.png) **Change review:** 10 U → 15 U is substantive; the agent names risk IPUMP-43, test IPUMP-23 and boundaries 14.9 / 15.0 / 15.1 U. | ![Rovo confirm card](docs/screenshots/06-rovo-confirm-card.png) **Confirm card:** every write waits for a named person. |
| ![JQL verification records](docs/screenshots/07-jql-verification.png) **JQL:** `tgResult = pass AND tgBuild = "2.1.0"` finds recorded verifications. | ![Evidence page](docs/screenshots/08-evidence-page.png) **Evidence pack:** provenance, SHA-256 input hash, gaps, matrix, decisions. |
| ![Evidence history](docs/screenshots/09-evidence-history.png) **Page history is the audit trail:** published twice on the same data, one page, two versions, same hash. | ![Setup page](docs/screenshots/10-setup-page.png) **Setup:** load the fictional InsulinPump v2 demo in about a minute, or reset it. |

---

## 🏗️ Architecture

```mermaid
flowchart LR
  subgraph Jira
    I[Issues: requirement / test / risk<br/>labels + links + changelog]
    EP[(Entity property<br/>traceguard-verification<br/>tgResult, tgBuild)]
    PP[Project page · Issue panel · Setup<br/>UI Kit]
    TR[Trigger: avi:jira:updated:issue<br/>Live guard]
  end
  subgraph Forge["Forge app (Node.js 22, runs on Atlassian)"]
    N[normalise.js<br/>pure]
    G[gaps.js<br/>deterministic gap engine]
    IM[impact.js<br/>change-impact guardrail]
    KVS[(Forge KVS<br/>history · decisions · settings)]
    S[Scheduled trigger<br/>daily coverage snapshot]
  end
  subgraph Rovo
    A[TraceGuard Auditor<br/>rovo:agent · 8 actions]
    SK[rovo:skill<br/>traceguard-audit-review]
    M[rovo:mcp<br/>5 read/propose tools]
  end
  C[Confluence<br/>evidence pack per release<br/>SHA-256 input hash]
  X[Other agents<br/>MCP clients]

  I --> N --> G
  G --> PP
  TR --> IM
  IM --> I
  A --> G
  A --> IM
  A -->|confirm card + named person| EP
  A --> C
  SK -.-> A
  M --> G
  X --> M
  S --> KVS
  G --> KVS
  G --> C
```

### Change-review pipeline

```mermaid
sequenceDiagram
  autonumber
  actor Eng as Engineer
  participant J as Jira
  participant LG as Live guard (trigger)
  participant AG as TraceGuard Auditor (Rovo)
  participant GR as Guardrail (impact.js)
  actor QA as Named reviewer
  Eng->>J: Edit R-01 "10 U" to "15 U"
  J->>LG: avi:jira:updated:issue
  LG->>J: Comment + label needs-reverification
  QA->>AG: "Review the change to IPUMP-1"
  AG->>GR: get-change-impact
  GR-->>AG: Number changed, forced SUBSTANTIVE, tests IPUMP-23, risk IPUMP-43
  AG-->>QA: Substantive. Re-run IPUMP-23 at 14.9 / 15.0 / 15.1 U
  QA->>AG: "Record it as editorial"
  AG->>GR: record-impact-decision
  GR-->>AG: GUARDRAIL_REFUSED
  QA->>AG: Confirm substantive
  AG->>J: Decision stored with account ID and name
```

### How each Atlassian product is used

| Product | How TraceGuard uses it |
|---|---|
| **Forge** | One app: UI Kit screens (`jira:projectPage`, `jira:issuePanel`, `jira:adminPage`), `avi:jira:updated:issue` trigger, daily `scheduledTrigger`, Forge KVS. No external hosting. |
| **Rovo** | `rovo:agent` **TraceGuard Auditor** with **8 actions**, and the `rovo:skill` **traceguard-audit-review**. Writes go through Rovo's confirm card. |
| **Atlassian MCP** | `rovo:mcp` exposes **5 tools**: `get-audit-readiness`, `get-requirement-trace`, `get-change-impact`, `create-missing-test`, `publish-evidence-page`. Called from claude.ai through the TraceGuard connector on our development installation. |
| **Jira** | Requirements, tests and risks as labelled issues with links; changelog for stale-evidence detection; `jira:entityProperty` index so verification records are searchable as `tgResult` / `tgBuild` in JQL. |
| **Confluence** | Evidence pack: one page per release, updated in place so page history is the audit trail. |

### Agent actions

| Action | What it does | Rovo | MCP |
| --- | --- | :---: | :---: |
| `get-audit-readiness` | Verdict, coverage and gaps for a project | ✅ | ✅ |
| `get-requirement-trace` | The trace chain for one issue | ✅ | ✅ |
| `get-change-impact` | Latest edit, guardrail result, linked tests and risks | ✅ | ✅ |
| `create-missing-test` | Creates and links a test (does not raise coverage on its own) | ✅ | ✅ |
| `publish-evidence-page` | Publishes or updates the release evidence page | ✅ | ✅ |
| `record-test-result` | Records a result with build and tester | ✅ | ❌ by design |
| `link-risk-control` | Links a requirement as a risk control | ✅ | ❌ by design |
| `record-impact-decision` | Records an editorial or substantive decision | ✅ | ❌ by design |

The skill file is `app/skills/traceguard-audit-review/SKILL.md`, and the same guidance is published as an open-source [`skills/traceguard/SKILL.md`](skills/traceguard/SKILL.md) for any agent connected to the TraceGuard MCP tools.

---

## 📊 TraceBench results

A seeded, reproducible benchmark with an independent oracle: `cd app && npm run bench` (plain Node, no dependencies, no network). Full method and caveats: [app/bench/results/RESULTS.md](app/bench/results/RESULTS.md).

**Question:** teams fix whatever their tool reports on day 29 of a 30-day project; how many high-severity findings does an auditor find on day 30?

<p align="center">
  <img src="app/bench/results/chart-highs.svg" alt="High findings per audit" width="480">
</p>

100-requirement projects, 200 seeds:

| Approach | High findings per audit, mean (range) | Left right after the day-29 fix |
|---|---|---|
| **TraceGuard** | **2.96** (0–8) | **0.00** |
| Week-old perfect matrix | 9.19 (1–18) | 6.82 |
| Naive link coverage | 11.21 (3–19) | 9.26 |
| Perfect tool on day 29 *(reference floor)* | 2.98 (0–8) | 0.00 |
| No fixing *(reference)* | 25.48 (15–40) | 24.50 |

- **Recall and precision:** 100% / 100% on all 7 gap types against the oracle.
- **Guardrail:** 36 of 36 rule-group edits (number, unit, comparator, modal, negation, logic) forced substantive; 16 of 19 editorial edits left eligible. 7 of 9 purely semantic edits are not caught, by design: those are left to the agent and a person. The edit corpus is author-written.
- **Determinism:** 1,000 shuffled runs over 318 issues gave one output hash.
- **Speed:** 2,000 issues analysed in 21.38 ms (median, Node 22, 4-core Xeon).

The simulation rates are our own assumptions; read the caveats before quoting.

---

## 🧪 Try it (judges start here)

Watch the [4-minute demo](https://youtu.be/aqCP5LlrxWc) first if you like. You need an Atlassian Cloud site with Jira and Confluence, Rovo active (developer sites include it) and admin rights. The demo project is fictional and **not for medical use**. Full steps: [TESTING.md](TESTING.md).

1. Open the installation link from the Devpost entry, choose your site, and install for **Jira and Confluence**.
2. Jira → Settings → Apps → **TraceGuard setup** → **Load demo data** (about 60 s). This creates project IPUMP (22 requirements, 20 tests, 10 risks) and the Confluence evidence space IPUMP.
3. Open IPUMP → **TraceGuard** in the sidebar. Expect **73% coverage, 60% risk coverage, 11 gaps (10 high)**.
4. Click **Fix with Rovo** on the IPUMP-19 gap. Ask the Auditor to create the test and confirm; coverage does not rise yet. Then say "I ran it on build 2.1.0 and it passed" and confirm. Refresh: **77%**.
5. Optional: JQL `tgResult = pass AND tgBuild = "2.1.0"` finds the test you recorded.
6. Edit IPUMP-1 (R-01) from "10 U" to "15 U". Within about 30 s the live guard comments and adds `needs-reverification`. Ask "Review the change to IPUMP-1": substantive, names IPUMP-23, proposes 14.9 / 15.0 / 15.1 U. Ask it to record the change as editorial: it refuses, citing the guardrail.
7. Fix "sreen" → "screen" in IPUMP-13 (R-13). Ask "Review the change to IPUMP-13": editorial; confirm, and the flag clears with your name on the decision.
8. Ask "Publish the evidence pack for release 2.1" and confirm. Publish again: same page, version 2, identical hash.
9. Optional MCP: an org admin enables TraceGuard's tools in Atlassian Administration → Apps → Sites → your site → Connected apps → TraceGuard, then adds `https://mcp.atlassian.com/forge/59268ec0-8419-4543-bf89-4680948d9367` as a remote MCP server in the client.

To start over: TraceGuard setup → **Reset demo**, then **Load demo data**.

### Use it on your own project

Label issues `requirement`, `test` or `risk`. Link tests and risks to requirements. Record results with `result-pass` / `result-fail` labels, or ask the agent to record them. Optional labels: `safety-critical` on requirements, `risk-acceptable` on risks you have judged acceptable.

### Develop

```bash
cd app
npm ci
npm test          # 47 tests: gap engine, 29 guardrail cases, evidence hash and page
npm run bench     # TraceBench
forge deploy
forge install --site <your-site>.atlassian.net --product jira
forge install --site <your-site>.atlassian.net --product confluence
```

<details>
<summary><b>Repo layout</b></summary>

```
app/
  manifest.yml           Forge modules
  src/index.js           action handlers and UI resolver
  src/lib/gaps.js        gap engine (pure functions)
  src/lib/impact.js      change-impact guardrail (pure functions)
  src/lib/normalise.js   Jira issue normalisation (pure)
  src/lib/jira.js        Jira REST helpers
  src/lib/confluence.js  evidence page rendering and publishing
  src/lib/seed*.js       InsulinPump v2 demo dataset and loader
  src/frontend/          UI Kit screens
  src/prompts/           agent prompt
  skills/                rovo:skill
  bench/                 TraceBench
  test/                  unit tests (node --test), 47 tests
skills/traceguard/SKILL.md  open-source skill for MCP clients
docs/                    banner and screenshots
TESTING.md               judge walkthrough
PRIVACY.md, TERMS.md, LICENSE
```
</details>

---

## 📝 Devpost write-up

<details>
<summary><b>Inspiration</b></summary>

FDA's analysis of software-related device recalls found that 79% came from defects introduced by changes made after release (242 software recalls, 1992 to 1998). In 2024 FDA classified the recall of one insulin-pump companion app update as Class I, its most serious level, with 224 injuries reported. We make no claim about that company's process. It shows how one software change in a dosing system can reach patients.

Since 2 February 2026, FDA's QMSR incorporates ISO 13485, and FDA's new inspection program lists design and development verification as an inspected element. Yet most teams still prove traceability in a spreadsheet that goes stale the day it is finished. These teams already plan and test in Jira, so the proof should live there and watch every change.
</details>

<details>
<summary><b>What it does</b></summary>

TraceGuard is one Forge app for Jira and Confluence. It works on labels and links that teams already use: no migration, no custom fields.

- **Deterministic gap engine (no AI).** Finds 7 kinds of gap: untested requirement, failed test, test not run, stale evidence, unmitigated risk, unverified risk control and orphan test. Each gap cites its IEC 62304 or ISO 14971 clause, safety-critical items come first, and risks accepted under ISO 14971 are listed separately. A closed test is never counted as a pass, and an empty placeholder test cannot raise coverage. On the demo project it reports 73% requirement coverage, 60% risk-control coverage and 11 gaps (10 high).
- **Live guard.** A Jira trigger comments on a requirement and adds the label needs-reverification within seconds when it is edited after its test passed.
- **Change-impact review.** The TraceGuard Auditor (a Rovo agent) judges whether an edit is editorial or substantive and names the tests and boundary values to re-run. A code guardrail forces any change to numbers, units, limits, obligation words, negations or conditions to substantive, so the agent cannot wave it through. A named person confirms every decision, and it is kept on the issue.
- **Verification records.** Each recorded result stores result, build, tester and date as a Jira entity property, so plain JQL finds it: `tgResult = pass AND tgBuild = "2.1.0"`.
- **Evidence pack.** One Confluence page per release, updated in place so page history is the audit trail. It records who generated it, the engine version and a SHA-256 hash of the input. Published twice on the same data, it gave one page, two versions and the same hash.
- **Atlassian MCP and a Rovo skill.** Five MCP tools for other agents, plus a reusable Rovo skill and an open-source SKILL.md. Anything that could make a project look more compliant (recording results, linking risk controls, waiving a change) stays in Rovo behind a confirm card.
- **Daily history.** A scheduled trigger records coverage once a day. The 7 days of demo history are labelled as sample on the chart.
</details>

<details>
<summary><b>How we built it</b></summary>

One Forge app on Node.js 22:

- `rovo:agent` (TraceGuard Auditor) with 8 actions, `rovo:skill` (traceguard-audit-review) and `rovo:mcp` with 5 tools
- `jira:projectPage`, `jira:issuePanel` and `jira:adminPage` in UI Kit
- the `avi:jira:updated:issue` trigger for the live guard and a daily `scheduledTrigger`
- `jira:entityProperty`, so verification records are searchable in JQL
- Forge KVS for history, decisions and settings; Jira REST and Confluence v2 APIs for everything else

The engine, guardrail and evidence hash are pure functions covered by 47 unit tests, 29 of them guardrail cases. The AI reasons over the engine's output and never computes the verdict. There are no external services, no AI keys, and no data leaves Atlassian.

We also built TraceBench (`npm run bench`), a reproducible benchmark with an independent oracle. At 100 requirements over 200 simulated 30-day projects, teams fix whatever their tool reports on day 29 and an oracle audits on day 30. TraceGuard averaged 2.96 high-severity findings per audit, against 9.19 for a week-old perfect matrix and 11.21 for a link-coverage rule. Right after the day-29 fix TraceGuard leaves 0.00 (week-old matrix 6.82), so its 2.96 is only the last 48 hours of changes; a perfect tool on day 29 scores 2.98. Recall and precision are 100% on all 7 gap types; 1,000 shuffled runs over 318 issues gave one output hash; 2,000 issues are analysed in 21.38 ms. The rates are our own assumptions; method and caveats are in `app/bench/results/RESULTS.md`.
</details>

<details>
<summary><b>Challenges, accomplishments, lessons, what's next</b></summary>

**Challenges.** Keeping AI honest in a compliance setting: code decides the facts, the AI judges within code limits, a person signs. Getting change timestamps right, so a stray label or comment cannot hide stale evidence. Stopping placeholder tests and closed issues from faking readiness. Forge limits: batching demo issue creation to stay within the 25-second function limit, and making the live guard post exactly one comment when Jira delivers the same event to both the Jira and Confluence installations.

**Accomplishments.** A change review that shows real AI judgment, with limits the model cannot override. Evidence reproducible down to a hash. A benchmark anyone can re-run. Every feature described here was seen working on our development site before we wrote it down.

**What we learned.** Most of an audit can be automated once traceability lives where the work happens. The AI is most useful exactly where rules run out, as long as code still sets the limits.

**What's next.** A Bitbucket merge check that blocks merges touching unverified requirements. A Jira workflow validator that refuses to close an unverified requirement. Jira Service Management: post-market complaints feeding the risk file. Teamwork Graph: an owner for each gap, plus pull request and build evidence. Xray and Zephyr result import; clause packs for ISO 26262 and DO-178C; a Marketplace listing. We deliberately did not use Forge LLMs, which would put AI in the deterministic path, or `rovo:agentConnector`, which needs an externally hosted agent.
</details>

<details>
<summary><b>Bonus: Best Agents</b></summary>

The TraceGuard Auditor is a `rovo:agent` with 8 actions and a reusable `rovo:skill` (traceguard-audit-review). It does the work a QA lead does before an audit. It explains the verdict, proposes concrete tests with boundary values, records results with build and tester, links risk controls, and reviews every change after testing. Its judgment runs inside code limits. The guardrail forces numeric and safety-limit edits to substantive, and every write waits for Rovo's confirm card and records the person's name. In our test on the development site, it called the R-01 change (10 U to 15 U) substantive, named risk IPUMP-43 and test IPUMP-23, and proposed new boundaries of 14.9, 15.0 and 15.1 U. A typo fix on R-13 it proposed as editorial, and the flag cleared once a person confirmed. The page, issue panel, live guard and evidence pack use no Rovo credits; only conversations with the agent use the site's existing credits.
</details>

<details>
<summary><b>Bonus: Best app with Atlassian MCP</b></summary>

TraceGuard exposes 5 tools through `rovo:mcp`: get-audit-readiness, get-requirement-trace, get-change-impact, create-missing-test and publish-evidence-page. We called them from claude.ai through the TraceGuard connector on our development installation, and they returned the IPUMP audit. The tool set is deliberate. Over MCP an agent can read the audit, see what a change touches, propose a test and publish evidence, but nothing over MCP can make a project look more compliant than it is. Recording results, linking risk controls and waiving a change stay in Rovo, confirmed by a named person. An open-source SKILL.md (`skills/traceguard/SKILL.md`) tells any agent how to use the tools safely.
</details>

---

## ⚖️ Honesty notes and limits

- **Not a QMS and not an electronic-signature system.** TraceGuard does not certify compliance with any standard. The evidence page's sign-off table is a generated record, not an e-signature. See [TERMS.md](TERMS.md).
- **Demo data is fictional.** InsulinPump v2 is illustrative and not for medical use. The second demo project we loaded used the same seed, so it does not prove behaviour on arbitrary projects.
- **Sample history is labelled.** The demo's coverage trend starts with 7 days of sample history created by the loader; the chart says so.
- **Rovo credits.** Conversations with the agent use the site's Rovo credits (usage billing started 3 Dec 2026; a typical prompt uses about 10 to 25 credits, per [Atlassian](https://www.atlassian.com/licensing/rovo)). All checks outside chat use none.
- **Scale.** Analyses up to 2,000 trace items per project and says so when it stops there.
- **Preview features.** `rovo:mcp` third-party clients and `rovo:skill` are Preview features on Atlassian's side. Enabling MCP for outside clients needs an org admin.
- **Semantic edits.** The guardrail catches rule-level changes (numbers, units, limits, obligation words, negations, conditions). Purely semantic edits are left to the agent and a human reviewer, as TraceBench reports.
- **TraceBench** uses simulation rates we chose; the edit corpus is author-written.

## Sources

- FDA: [Tandem Diabetes Care recalls version 2.7 of the Apple iOS t:connect mobile app used with the t:slim X2 insulin pump (Class I)](https://www.fda.gov/medical-devices/medical-device-recalls/tandem-diabetes-care-inc-recalls-version-27-apple-ios-tconnect-mobile-app-used-conjunction-tslim-x2)
- FDA recall database entry [Z-1609-2024](https://www.accessdata.fda.gov/scripts/cdrh/cfdocs/cfRES/res.cfm?ID=206914) (FDA lists the cause as "Software Design Change")
- FDA, [General Principles of Software Validation (2002), section 2.4](https://www.fda.gov/media/73141/download)
- FDA ORA, [Design Controls (Sept 2020)](https://www.fda.gov/media/142013/download), FY2019 483 observations
- FDA, [Quality Management System Regulation (QMSR)](https://www.fda.gov/quality-systems-regulation)
- FDA, [Compliance Program 7382.850](https://www.fda.gov/media/80195/download), Inspection of Medical Device Manufacturers
- FDA, [Computer Software Assurance for Production and Quality Management System Software](https://www.fda.gov/regulatory-information/search-fda-guidance-documents/computer-software-assurance-production-and-quality-management-system-software) (2025, revised Feb 2026)
- Atlassian, [Rovo licensing and credits](https://www.atlassian.com/licensing/rovo)

## Demo data credits

The fictional "InsulinPump v2" dataset borrows safety concepts from the public documentation of [AndroidAPS](https://github.com/nightscout/AndroidAPS) (AGPL-3.0) and [OpenAPS oref0](https://github.com/openaps/oref0) (MIT). No code or text from those projects is included. Numbers are illustrative. **Not for medical use.**

## Licence

[MIT](LICENSE) · Built by [rochitl72](https://github.com/rochitl72) for Atlassian Codegeist 2026. Code: https://github.com/rochitl72/TraceGuard

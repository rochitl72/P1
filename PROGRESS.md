# Progress log

Newest first. Anyone (or any machine) picking this up: read **Next steps** first.

## Final push (20 Dec 2026, branch claude/project-thread-wy3shi)

Working from the final-push brief. Branch is `claude/project-thread-wy3shi` (the session's branch), not `final-push`. Known-good tag: `pre-final-push` (= main at 055059f).

### Phase 0 baseline
- `npm ci && npm test`: 4/4 pass.
- Dev site numbers before this work (from 20 Dec checks): coverage 73%, risk coverage 60%, 11 gaps (8 high, 2 medium, 1 low).
- Calls without a user: only the `reqGuard` product trigger. Everything else (UI resolvers, Rovo actions, MCP tools) runs with a user. `jira()`/`confluence()` used to fall back silently to the app identity on any thrown error.

### Phase 1 and 2 code (done, deployed to development 20 Dec 16:11 UTC)
- 1.2 Evidence space: KVS `settings:{projectKey}`; setup page field + "Create evidence space" (v2 POST /wiki/api/v2/spaces, then v1); demo loader creates the space; publish order: input → setting → space with project key → `NO_EVIDENCE_SPACE`. Never "first space".
- 1.3 Engine: normalisation moved to pure `src/lib/normalise.js`. (a) Done is not a pass (`doneCountsAsPass`, default false). (b) Result time = last result-label change or verification record; spec time = last summary/description/AC edit or null; full changelog fetched when search truncates it. (c) TEST_NOT_RUN high with no passing test; STALE high on safety-critical; `safety` flag; safety-first sort. (d) `risk-acceptable` → state accepted, no gap, own table. (e) Clause citations per the brief's table (clause groups where unsure). (f) Sorted, order-independent output (50-order hash test). (g) No silent user→app fallback; trigger passes `asApp` explicitly; `currentUser()`; confirmations name the user. (h) `truncated` carried to summary, page, agent output, evidence pack.
- 2.1 Change-impact review: `src/lib/impact.js` guardrail, `impactStore.js`, actions `get-change-impact` (GET) and `record-impact-decision` (CREATE; STALE_REVIEW, GUARDRAIL_REFUSED; recomputes server-side). Engine suppresses stale only when an editorial decision covers the latest edit. STALE prompt on the page, decision on matrix and issue panel, live-guard comment hint. Seed data per Appendix C (R-01 10 U, T-01 boundaries, R-13 "sreen", T-05 steps). Reset clears decisions and settings.
- 2.2 Verification records: `traceguard-verification` issue property (result, build, tester, testerName, recordedAt), `jira:entityProperty` index (tgResult, tgBuild, tgRecordedAt, tgTester), `build` input on record-test-result, fetched via `properties=` on search/jql. Note: tgBuild is a `string` alias, so JQL uses `tgBuild = "2.1.0"` (exact match), not `~`.
- 2.3 Evidence pack: one page per release titled `TraceGuard evidence · {project} · {release|current}`, upserted (new version with message); provenance block (time, name + account ID, engine version 2.0.0, SHA-256 input hash); decisions, verification records, accepted risks, truncation warning; sign-off note; content property `traceguard-provenance`.
- 2.4 MCP tools = get-audit-readiness, get-requirement-trace, get-change-impact, create-missing-test, publish-evidence-page. Rovo skill `traceguard-audit-review` (app/skills/…/SKILL.md) on the agent; `app.rovo` metadata (tag tguard) for the 5 Jan 2027 rule; open skill at skills/traceguard/SKILL.md + skills/README.md.
- 1.4 wording: page "How it works" now says 8 actions + skill, 5 MCP tools, Rovo-credit wording instead of "$0"; trend chart labelled "Includes 7 days of sample history…".
- Tests: 47 pass (engine, 29 guardrail cases, evidence hash/HTML).

### Smoke test on the dev site (20 Dec, ~16:20–16:35 UTC, Mac Chrome)
- Reset demo (deleted project IPUMP), Load demo data: all 6 steps OK; Confluence space IPUMP created automatically and saved as the evidence space.
- Page: **73% coverage, 60% risk coverage, 11 gaps (10 high, 0 medium, 1 low)**, safety-critical first.
- Fix with Rovo on IPUMP-19 opened TraceGuard Auditor with the prompt filled in and sent (PROGRESS item "never confirmed" is now confirmed).
- Agent proposed a test, Rovo confirm card, created IPUMP-53. Page stayed at 73%. "I ran IPUMP-53 on build 2.1.0 and it passed": confirm card showed Build 2.1.0; recorded by Rochit Len. Page: **77%, 10 gaps, 9 high**. JQL `tgResult = pass AND tgBuild = "2.1.0"` returns IPUMP-53.
- R-01 (IPUMP-1) description 10 U → 15 U: live guard (as app) commented and added needs-reverification. "Review the change to IPUMP-1": substantive, cited the numbers rule, named IPUMP-23 with 14.9/15.0/15.1 U, risk IPUMP-43 critical. Asked to record it as editorial: the agent refused on the guardrail (it did not call the action, so the server-side GUARDRAIL_REFUSED path was not exercised on site). Substantive decision recorded with comment naming Rochit Len.
- R-13 (IPUMP-13) summary "sreen" → "screen": agent proposed editorial; confirmed; flag removed; gap cleared; issue panel shows "Latest change review: editorial" with rationale. Page: 73%, 11 gaps, 10 high (R-01 now stale).
- Publish evidence twice: one page, versions 1 and 2, both by Rochit Len, version message "Coverage 73% · 10 high gaps · generated by Rochit Len", identical SHA-256 hash 598e24ee…9858 in both versions; all 8 sections present; content property traceguard-provenance stored.
- Bug found and fixed: the release field dropped characters ("2.1" became "1"), so a test page "TraceGuard evidence · IPUMP · 1" exists in space IPUMP. Fixed (uncontrolled Textfield); redeployed.

### Not done yet / cut
- 1.1a clean-site install: skipped for now by the owner's decision (second account), maybe Tuesday.
- 2.4 external MCP client connection: tools enabled on 20 Dec for both dev installs (Jira and Confluence) in Atlassian Administration > Connected apps > traceguard > Expose tools to MCP-compatible apps. Outside-client call not yet verified (endpoint https://mcp.atlassian.com/forge/59268ec0-8419-4543-bf89-4680948d9367).
- 2.5 workflow validator, 2.7 automation digest: optional, not started. 2.6 scheduled snapshot: done.

## Next steps

1. Day 4 polish: matrix page screenshots, empty states, settings for custom labels, readable agent answers.
2. Evidence pages currently land in the first Confluence space (Employee Onboarding on the dev site). Create a Confluence space with key IPUMP and TraceGuard will use it automatically (auto-create did not work on this site).
3. Stretch: `rovo:mcp` module, Teamwork Graph owner lookup.
4. Deploy to production (`forge deploy -e production`, then `forge install --upgrade`), create the installation link, test on a second clean site.
5. README, Devpost text, video.

## Done on 15-16 Dec

- Developer Space "TraceGuard" (id a26f59f1-a1e6-4b6a-9125-32fa501ab746), app registered, deployed (v4.0.0 on development), installed in Jira and Confluence on one-atlas-hmfl.
- Demo loaded from Jira settings, Apps, TraceGuard setup: project IPUMP, 52 issues. TraceGuard page shows 73% coverage and exactly the 11 planned gaps.
- Rovo agent tested end to end in Jira: "Are we audit ready?" gives a correct, grouped answer; "propose a test for IPUMP-19" asks, then creates IPUMP-53 after confirmation; "publish evidence page" writes a Confluence page. Rovo also shows its own Confirm card before each write action.
- Run Forge only from PowerShell on Windows (Git Bash deleted the saved login once). Changing scopes needs `forge deploy --approve MAJOR_VERSION_RULE` then `forge install --upgrade` for jira and confluence.
## Setup notes

- Dev site: `one-atlas-hmfl.atlassian.net` (Jira, Confluence, Rovo), free dev licence to 2027-03-15.
- Forge CLI 16.1. It warns on Node 26 but works; Node 24 is installed via `fnm` if needed (`fnm use 24`, then reinstall `@forge/cli` under it).
- Forge login lives in the OS keychain of each machine: on the Mac run `forge login` once with an Atlassian API token.
- Never commit tokens. `.gitignore` covers `.env` and keys.

## Log

### 15 Dec 2026 (Windows PC)

- Read the plan, confirmed toolchain (Node 26, Forge CLI 16.1 logged in, git).
- Wrote the Forge app from scratch in `app/`: gap engine, Rovo agent with 6 actions, matrix project page, issue panel, admin demo loader, Confluence evidence page.
- Demo dataset InsulinPump v2 (22 requirements, 20 tests, 10 risks) with 11 planned gaps; unit tests confirm the engine finds exactly those (`npm test`, 4 passing).
- Checked licences: AndroidAPS is AGPL-3.0, oref0 is MIT. We only reuse public safety concepts, no code.
- Blocked: `forge create/register` needs a Developer Space and acceptance of Forge terms and usage pricing. Asked the owner.



## Update 16 Dec (handoff to Mac)

Done: live guard (trigger on issue update), coverage trend chart (Forge KVS), Fix with Rovo buttons, Reset demo, rovo:mcp module. Dev v5 deployed and installed; production v2.0.0 deployed.

Next:
1. Installation link: Developer Console > traceguard > Distribution > Edit > Sharing, tick Jira + Confluence, needs support contact / privacy / terms details (owner decides).
2. Evidence pages still land in space EO; create a Confluence space with key IPUMP to fix.
3. Test the MCP server from an outside client; confirm Fix with Rovo prompt prefill.
4. Test on a second clean site, then README, Devpost text, video. Deadline 22 Dec 2026 12:00 PM PT.

Mac setup: git clone https://github.com/rochitl72/TraceGuard, cd TraceGuard/app, npm install, npm i -g @forge/cli, forge login (needs your Atlassian API token, paste it yourself in the terminal), then forge deploy -e development.

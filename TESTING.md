# Testing TraceGuard

TraceGuard is an Atlassian Forge app for Jira and Confluence with a Rovo agent (TraceGuard Auditor). The demo project is fictional
("InsulinPump v2"); it is not for medical use. Numbers below are what the page showed on our development site after a fresh
demo load; they are re-checked before submission.

## Before you start

- A Jira + Confluence Cloud site with Rovo enabled (a free Atlassian developer site works).
- Site admin rights (the demo loader creates a Jira project and a Confluence space).

## Steps (about 15 minutes)

1. **Install.** Open the installation link given on the TraceGuard Devpost submission page (the Forge Developer Console → TraceGuard → Distribution link), choose your site, and install for **Jira and Confluence**. Accept the scopes.
2. **Load the demo.** Jira → Settings (cog) → Apps → **TraceGuard setup** → **Load demo data** (about 60 s). It creates project
   IPUMP (22 requirements, 20 tests, 10 risks), the Confluence evidence space IPUMP, and 7 days of trend history that the page labels as sample.
3. **Open the page.** Project IPUMP → **TraceGuard** in the sidebar. Expect **73% coverage, 11 gaps, 10 high** (risk coverage 60%).
   Gaps are sorted high first, safety-critical first, each with its IEC 62304 / ISO 14971 clause.
4. **Close a gap with the agent.** On the IPUMP-19 gap click **Fix with Rovo**. The TraceGuard Auditor opens with the question filled in.
   Ask it to create the test and confirm on Rovo's card. Coverage does **not** go up yet (an unrun test is still a high gap).
   Then say "I ran it on build 2.1.0 and it passed" and confirm. Refresh the page: coverage rises to 77%.
5. **Search the evidence in JQL (optional).** Jira issue search: `tgResult = pass AND tgBuild = "2.1.0"` finds the test you just recorded,
   with tester and date stored on the issue.
6. **Change review: substantive.** Edit the description of the requirement summarised "[R-01] Bolus calculator shall never recommend…":
   change "10 U" to "15 U". Within about 30 s the live guard adds a comment and the label needs-reverification.
   Ask the Auditor "Review the change to IPUMP-1" (use the key of R-01). It must call the change **substantive**, name T-01 and propose
   14.9 / 15.0 / 15.1 U boundaries. Tell it the change is only editorial: TraceGuard refuses (GUARDRAIL_REFUSED) and says why.
7. **Change review: editorial.** Edit the summary of "[R-13] … home sreen" to fix "sreen" → "screen". Ask "Review the change to IPUMP-13"
   (the key of R-13). The agent proposes editorial; confirm. The flag clears, and the page and issue panel show the decision with your name.
8. **Evidence pack.** Ask "Publish the evidence pack for release 2.1" and confirm (or use the page's Evidence pack tab). Open the
   Confluence page: provenance with your name, engine version and SHA-256 input hash; verdict; gaps; matrix; risks; decisions; verification
   records. Publish again: it is the same page with a second version in page history. With no data change, the hash is identical.
9. **MCP (optional).** An org admin enables TraceGuard's tools for outside clients (Atlassian Administration → Apps → Sites → your site →
   Connected apps → TraceGuard). Add `https://mcp.atlassian.com/forge/59268ec0-8419-4543-bf89-4680948d9367` as a remote MCP server in your
   client and approve the OAuth screen. Five tools are exposed; recording results, risk-control links and change waivers stay in Rovo by design.
   See `skills/README.md`.

## Reset

TraceGuard setup → **Reset demo** deletes the demo issues and clears TraceGuard's stored history, decisions and settings for that project.
Then **Load demo data** again.

## Unit tests

```
cd app && npm ci && npm test
```

Covers the gap engine rules, the change-impact guardrail (29 cases) and the evidence hash and page.

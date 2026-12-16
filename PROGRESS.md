# Progress log

Newest first. Anyone (or any machine) picking this up: read **Next steps** first.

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

Mac setup: git clone https://github.com/rochitl72/P1, cd P1/app, npm install, npm i -g @forge/cli, forge login (needs your Atlassian API token, paste it yourself in the terminal), then forge deploy -e development.

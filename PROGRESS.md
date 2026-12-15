# Progress log

Newest first. Anyone (or any machine) picking this up: read **Next steps** first.

## Next steps

1. In Jira: Settings, Apps, TraceGuard setup, Load demo data (project IPUMP). Needs a signed-in browser.
2. Open Rovo chat, pick TraceGuard Auditor, ask "Are we audit ready for project IPUMP?". Fix whatever breaks.
3. Deploy to production and create the installation link (day 6).

## Done on 15 Dec

- Developer Space "TraceGuard" created (id a26f59f1-a1e6-4b6a-9125-32fa501ab746), Forge terms accepted with the owner's OK.
- App registered (id in manifest.yml), deployed to development, installed in Jira and Confluence on one-atlas-hmfl.
- Run Forge only from PowerShell on Windows. Running it from Git Bash deleted the saved Forge login once.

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


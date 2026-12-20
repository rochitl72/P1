# TraceGuard skills for AI agents

`traceguard/SKILL.md` is an open skill file for any agent that can reach TraceGuard's tools over MCP
(Claude Desktop, Claude Code, Cursor, VS Code or another MCP client). The same instructions ship inside
the app as the Rovo skill `traceguard-audit-review` (`app/skills/traceguard-audit-review/SKILL.md`).

## Use it

1. Install TraceGuard on your Jira and Confluence site.
2. A site or org admin enables TraceGuard's MCP tools for outside clients: Atlassian Administration →
   Apps → Sites → your site → Connected apps → TraceGuard → enable the tools (Preview feature).
3. Add the remote MCP server `https://mcp.atlassian.com/forge/59268ec0-8419-4543-bf89-4680948d9367` to your
   client and approve the OAuth consent screen. Tools run with your own Jira and Confluence permissions.
4. Load `traceguard/SKILL.md` as a skill (or paste it into the agent's instructions).

## Tools exposed over MCP (5)

`get-audit-readiness`, `get-requirement-trace`, `get-change-impact`, `create-missing-test`, `publish-evidence-page`.

Recording a test result, linking a risk control and recording a change-impact waiver are deliberately
**not** exposed: anything that can raise the verdict needs Rovo's confirm card and a named person.
Over MCP, nothing can make a project look more compliant than it is.

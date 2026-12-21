# TraceGuard privacy policy

Last updated: 20 December 2026

TraceGuard is an Atlassian Forge app built for the Atlassian Codegeist 2026 hackathon.

## What data TraceGuard uses

- Jira issues, labels, issue links, issue properties and change history in the projects where you use it, to compute traceability gaps.
- Confluence spaces and pages, only when you ask it to publish or update an evidence page.
- Your Atlassian account ID and display name, when you confirm an action in Rovo (for example recording a test result or a change-impact decision), so the record shows who confirmed it.

## What TraceGuard stores

- In Forge storage on Atlassian: a coverage history per project (dates, percentages and counts), project settings (such as the evidence space key), the list of projects it tracks, and change-impact decisions. A decision holds the requirement key, the decision, your rationale, the affected tests, the time, and the account ID and display name of the person who confirmed it.
- In your Jira site: verification records stored as an issue property on test issues (result, build, note, time, and the tester's account ID and display name), plus the labels and comments the app adds.
- In your Confluence site: the evidence pages you ask it to publish, which name the person who generated them.

## Where data is processed

All processing runs on Atlassian's Forge platform for your Atlassian site. TraceGuard has no external servers, sends no data outside Atlassian, and uses no third-party analytics or AI providers. The Rovo agent is provided by Atlassian and follows Atlassian's own terms; conversations with it use your site's Rovo credits.

## Retention and deletion

Forge storage data stays while the app is installed and is deleted by Atlassian when you uninstall the app. Reset demo deletes the stored data for the demo project. Issues, comments, issue properties and pages the app writes at your request belong to your site and stay under your control.

## Contact

Open an issue at https://github.com/rochitl72/TraceGuard/issues.

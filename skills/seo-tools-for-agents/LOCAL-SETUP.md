# Set up SEO on this computer

Use this workflow when someone asks to set up ongoing SEO for a site. For a one-off question, run the relevant skill directly. Complete setup in a local project the owner controls. If this chat cannot write local files, give the owner a continuation prompt for their local agent containing the site, goal and progress.

## Establish the job

Read the website and existing project brief. Reuse known information. Confirm which outcome matters (for example booked furnace repairs), the priority service or product, the market and what counts as a conversion. Ask only for missing decisions. Choose an actual priority page from the site. Check for existing Search Console, Analytics and research connections before suggesting a new account. The public directory MCP supplies workflows.

## Build and populate the dashboard

The header identifies the client by domain. Set `companyName` in the private `site.json` when the client has a preferred display name. The focus page links directly to the selected URL.

Use Node.js 22 or later. Keep this skill and its scripts installed at a stable path. Resolve `scripts/workspace.mjs` relative to this guide. Create one private subfolder per client within the owner's project. The commands below use that script and a new folder named `seo-workspace`. Replace the example URL and goal.

    node workspace.mjs init seo-workspace https://example.com/service "Increase bookings for this service"
    node workspace.mjs refresh seo-workspace

Open the generated `dashboard.html` for an offline snapshot. For everyday use, start `node workspace.mjs serve seo-workspace` and give the owner the printed local link. Keep the process open while using the dashboard. The analytics panel separates exact-page search impressions and clicks from site-wide organic sessions. Use the work filter to review open jobs, decisions awaiting approval and completed checks.

With Google Application Default Credentials configured below, **Refresh analytics** reads Google directly and saves the report locally. With chat-only access, have the agent run the property reads and use **Import agent report** to select its verified JSON. If the owner already has a trusted local connector that fetches current data and imports it into this workspace, start the dashboard with `node workspace.mjs serve seo-workspace --connector "/absolute/path/to/runtime" "/absolute/path/to/adapter" [fixed arguments]`. Use an adapter chosen by the local operator that exits successfully only after validating and saving the report. Keep credentials in the connector. Exercise the button and hand the owner a repeatable launch command or shortcut.

The separate CLI refresh records a GET of the priority page, its final URL, HTTP response and any X-Robots-Tag. Use URL Inspection for Google's index verdict. Re-running init for the same page preserves saved work. Keep the private workspace out of source control and cloud publishing.

Verify the exact Search Console property with a read. Scope performance to the exact page, finalized Web results and a complete reporting window. Verify the selected GA4 property belongs to the business before using site-wide Organic Search sessions. Check the owner's named booking, order or inquiry event separately. If measuring that conversion is part of the owner’s goal, record any missing tracking as a follow-up. Use the [setup guide](https://seotoolsforagents.com/guides/codex-seo-setup) for missing connections and resume the read after consent.

Set the confirmed identifiers in the generated `site.json` fields `searchConsoleProperty` and `ga4Property`. Leave unavailable sources null. For agent-only connections or authorized exports, write a report JSON file inside the private workspace, then run `node workspace.mjs import seo-workspace seo-workspace/report.json`. The following is the input shape, with illustrative data. Replace it with the actual returned evidence. Omit a source when the read failed or the number is unknown.

    {
      "page": "https://example.com/service",
      "from": "2026-10-01",
      "through": "2026-10-28",
      "gsc": { "property": "sc-domain:example.com", "clicks": 3, "impressions": 101, "position": 14.1 },
      "ga4": { "property": "123456", "organicSessions": 12, "totalSessions": 52, "engagedSessions": 34 }
    }

For unattended Google refreshes, use a local authorized-user Google Application Default Credentials file with read-only Search Console and Analytics scopes and enabled APIs. Set `googleAuth` to `application-default` in site.json and run refresh under the same user that will run the schedule. The runner reads the standard gcloud ADC location or GOOGLE_APPLICATION_CREDENTIALS. It requests a rolling 28-day window ending four days ago. Keep credentials outside the project. An agent-only connector does not grant these credentials to a desktop scheduler. In agent-import mode the public check refreshes and the Google figures keep their reporting dates until a new import.

## Finish a job and remember the decision

Use the [onboarding skill’s job table](SKILL.md) to open the installed specialist for the customer’s question. Follow that specialist’s evidence and deliverable instructions. For a general setup, start with a technical check of the priority page. For a specific request, run the matching specialist directly. Save its exact skill name in the task’s `skill` field. Select a new skill for a follow-up when the job changes.

Choose a search question the owner can act on. Look for a relevant query gaining impressions, a landing page losing clicks or a valuable page missing from the index. For a query appearing on multiple URLs, add the exact search term as `query` on the task so the owner can compare the pages in Search Console. Use a task about GA4 events when the owner wants to measure a specific business conversion. Completing an agent check is routine workspace activity.

Use the available evidence to choose the first job. If Google cannot index the most important service page, investigate indexing. If relevant customers already reach the page and bookings cannot be measured, verify booking tracking. If the owner is considering a new service and market data could change the decision, try their existing provider first. Obtain approval for a quoted paid lookup. Start with the [provider comparison](https://seotoolsforagents.com/compare/seo-data-providers).

Run the check yourself. Append a real entry to `work.json`, preserving existing entries. Each entry has `status` (open, needs approval or done), `action`, dated `evidence`, and optionally `recheck` (what to compare and when). Record the completed check separately from any proposed fix. When there is a next step, add an open task with its specialist, the affected page and a concrete next action. Mark changes that need the owner’s decision as needs approval. Run `node workspace.mjs render seo-workspace` and inspect the dashboard. On the next session, read site.json, work.json, the latest check and the evidence dates before choosing another job.

Give each open task a concrete `nextStep` the owner or agent can carry out. For an event-measurement task set `check` to `ga4-events`. The connected dashboard can then fetch up to 100 event names and counts for the report dates. An import or custom connector can supply the same information in `ga4.events` as objects with `name` and `count`. Distinguish evidence that an event exists from a controlled test that verifies what triggers it.

In the work queue, **Copy task for Codex** hands over the task and existing evidence. **Record a finding** saves a dated observation and the chosen status. The owner can add a follow-up task in the same step. Preserve saved findings when an agent edits the queue.

## Schedule and prove the next run

The dashboard links directly to the selected page’s Search Console performance report and the site’s GA4 traffic acquisition report. For richer agent imports, request average position on the same page-filtered Search Console read. Fetch sessions and engaged sessions across all channels separately from organic sessions. Keep each source’s date range aligned. Older reports with only organic sessions still work.

For an existing weekly Windows task, open **Change schedule**, choose a weekday and local time, then save. The dashboard updates the task trigger, reads the next run from Windows, and keeps the existing connector action.

Confirm cadence, time zone and which data should refresh. For a Windows project with Task Scheduler, run these from PowerShell with the installed script path and absolute workspace path. Times are in the computer's current local time zone. The current user must be signed in for an interactive-user task. Point the task to a stable Node installation.

    ./schedule.ps1 -Mode Install -Workspace C:/Projects/client/seo-workspace -Day Monday -At 09:00
    ./schedule.ps1 -Mode Verify -Workspace C:/Projects/client/seo-workspace

Verify starts the registered action, checks its exit code and a new evidence file, reads the next fire time from the scheduler and updates the dashboard. Change or uninstall the task with `-Mode Remove` on the same workspace. Use Verify after moving the installation or changing Google access.

On macOS or Linux, use the owner's existing user scheduler. Register the absolute Node and workspace.mjs paths with the arguments `refresh <absolute workspace>`. For a connected-agent schedule, include the verified property reads, import, work review and render in the recurring prompt. Run the saved action under its actual identity, confirm a new dated check and the expected Google window, then read the enabled schedule and next run from the scheduler. Record those results in schedule.json using `name`, `verifiedAt`, `nextRun` and `scope`, then render. If the scheduler cannot confirm a future run, leave the workspace on demand and explain the missing step.

Hand the owner the local dashboard location, first finding and next action, verified data sources, schedule scope, and next run with time zone. Keep the owner's agent as the everyday interface.

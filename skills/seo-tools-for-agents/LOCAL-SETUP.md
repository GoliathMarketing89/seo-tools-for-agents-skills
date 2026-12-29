# Set up SEO on this computer

Use this workflow when someone asks to set up ongoing SEO for a site. For a one-off question, run the relevant skill directly. Complete setup in a local project the owner controls. If this chat cannot write local files, give the owner a continuation prompt for their local agent containing the site, goal and progress.

## Shared read-only Google connection

For a new client using Codex or Claude Code, prefer the GitHub installer below. It registers the private `stfa-google` stdio server and starts the dashboard. Open **Connections → Connect Google**. The customer signs in, chooses a verified Search Console property covering the focus page and confirms the correct GA4 property. Use the configured Desktop OAuth client or have the owner select the Desktop client file on their own computer. Never request a key, token or client JSON in chat. The dashboard verifies both reads and imports the first comparison. Reopen the project, allow the server, run `seo_google_status`, then verify the properties with `seo_google_report`. When using the standalone workspace command without the installer, register `node /absolute/path/to/google-mcp.mjs /absolute/path/to/seo-workspace` in the project manually.

In shared mode, **Refresh analytics** and scheduled refreshes read both reports via the same local MCP server. The agent can use `seo_search_console` for pages and queries or `seo_analytics` for organic landing pages and event names. Use only that project's approved data. If access is unavailable, open Connections and explain the error. Do not substitute another client's data or fall back to unrelated credentials. ADC, a local connector and report imports remain separate alternatives. Changing saved Google properties requires a separate workspace if existing evidence belongs to different properties.

## First run and updates

When installing for ongoing site reporting, use the bundled `scripts/workspace.mjs` to run `node workspace.mjs setup seo-workspace https://example.com/service "Increase qualified bookings"` with the actual site and goal. This builds the snapshot and serves the local dashboard in one step. Give the owner the printed link. Fresh setup proposes six dated tasks and enables property-wide reporting. Review these proposals against the business, replace generic tasks with evidence-based actions and keep their due dates relevant. The board does not schedule or execute work. For a page-only request, use the narrower init workflow below. Reuse existing workspaces and preserve their data and reporting preferences.

From the GitHub clone, `node install.mjs PROJECT URL "GOAL"` also installs the project skills. For a client using an older copy, back up any local skill changes and update the bundled skill directory as a unit, then render the existing workspace. Keep site data and local credentials out of the clone and any public web root.

**Overview** uses site totals when supplied and otherwise labels the focus page. The Google refresh reads Web results and GA4 Organic Search over adjacent 7, 28 or 90 day windows ending four days ago. Change the window in **Connections** and refresh. Import dates come from the file. If a metric is unavailable, omit it. Google may omit rows and reporting time zones differ.

For a verified agent import, include the following optional data alongside the exact-page fields shown below.

- With page reports enabled, supply `gsc.site` containing property-level clicks, impressions and optional daily rows in the same format as page daily data. Read the unfiltered property by date. Never sum URL or query rows to get site totals. Supply `gsc.discovery` with property query rows in the same format as `gsc.queries`. Preserve tracked keywords separately. Direct reads use the default query row limit and up to 25,000 URLs. Opportunity lists show up to ten matching rows.
- Use `ga4.organicKeyEvents` for GA4 keyEvents filtered to sessionDefaultChannelGroup equal to Organic Search. These are event counts, which can include repeated actions. Verify the configured event before describing leads or sales.
- Use `due` in YYYY-MM-DD local time for work items. The board accepts open, in progress, needs approval and done. A recorded finding is required to complete a card in the UI. Keep the original evidence, next steps and findings.

### Additional data providers

On **Connections**, import a JSON object or array of the custom table format below. Include a `page` field matching the exact workspace URL in each object. The same source, title and period replaces that table. Other periods stay available. For a live adapter, launch with `node workspace.mjs serve seo-workspace --provider /absolute/path/to/node /absolute/path/to/provider.mjs`. Select **Refresh provider reports**. A trusted local adapter runs with the workspace as its working directory, reads site.json, queries the owner's authorized tools and prints the same JSON to stdout. Keep credentials in the adapter's own secret store. Only output intended report data. The adapter must finish within 120 seconds and return at most 8 MB. Place --provider after any --connector arguments. Provider refresh is independent of the Google schedule.

## Establish the job

Read the website and existing project brief. Reuse known information. Confirm which outcome matters (for example booked furnace repairs), the priority service or product, the market and what counts as a conversion. Ask only for missing decisions. Choose an actual priority page from the site. Check for existing Search Console, Analytics and research connections before suggesting a new account. The public directory MCP supplies workflows.

## Build and populate the dashboard

The header identifies the client by domain. Set `companyName` in the private `site.json` when the client has a preferred display name. The focus page links directly to the selected URL.

Use Node.js 22 or later. Keep this skill and its scripts installed at a stable path. Resolve `scripts/workspace.mjs` relative to this guide. Create one private subfolder per client within the owner's project. The commands below use that script and a new folder named `seo-workspace`. Replace the example URL and goal.

    node workspace.mjs init seo-workspace https://example.com/service "Increase bookings for this service"
    node workspace.mjs refresh seo-workspace

Open the generated `dashboard.html` for an offline snapshot. For everyday use, start `node workspace.mjs serve seo-workspace` and give the owner the printed local link. Keep the process open while using the dashboard. The analytics panel separates exact-page search impressions and clicks from site-wide organic sessions. Use the work filter to review open jobs, decisions awaiting approval and completed checks.

With shared Google access or Google Application Default Credentials configured below, **Refresh analytics** reads Google directly and saves the report locally. With chat-only access, have the agent run the property reads and use **Import agent report** to select its verified JSON. If the owner already has a trusted local connector that fetches current data and imports it into this workspace, start the dashboard with `node workspace.mjs serve seo-workspace --connector "/absolute/path/to/runtime" "/absolute/path/to/adapter" [fixed arguments]`. Use an adapter chosen by the local operator that exits successfully only after validating and saving the report. Keep credentials in the connector. Exercise the button and hand the owner a repeatable launch command or shortcut.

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

For the alternative ADC mode, use a local authorized-user Google Application Default Credentials file with read-only Search Console and Analytics scopes and enabled APIs. Set `googleAuth` to `application-default` in site.json and run refresh under the same user that will run the schedule. The runner reads the standard gcloud ADC location or GOOGLE_APPLICATION_CREDENTIALS. By default it requests a rolling 28-day window ending four days ago. Keep credentials outside the project. An agent-only connector does not grant these credentials to a desktop scheduler. In agent-import mode the public check refreshes and the Google figures keep their reporting dates until a new import.

## Compare search performance

Use verified results for two adjacent, equal-length windows when available. Import the earlier window first and the current window last. The dashboard saves each validated window locally under `reports/` and compares the current window with the one immediately before it. Repeating a window updates that entry. Only use the same scope, source settings and finalized data. A missing count stays blank. A change from zero shows the absolute gain.

For an interactive daily chart, include `gsc.daily` with one object per reported day, for example `{"date":"2026-10-01","clicks":3,"impressions":101}`. Sort by ascending date. Check that both sums match the page totals. Leave out missing dates. Omit the daily field if the breakdown is incomplete or inconsistent. The chart supports 2 to 92 days. Direct Google refreshes request the prior 28 days and daily Search Console rows automatically. A Google access failure can leave these extra details unavailable.

## Search reports

Use the live dashboard’s **Search reports** link. Under **Keywords**, track up to 25 exact search terms for the property. Under **Winners & losers**, enable property-wide page reporting and choose clicks or impressions. Use **Change log** to record the actual publication date (Search Console Pacific time), URL and change. Put same-day edits to one URL in a single note. Keep proposed work in the queue until publication. Enable only the scope the owner requests. Saving these settings does not start a schedule.

Use the existing refresh or import workflow after saving. Direct Google refreshes use finalized Web data, the selected period and the preceding equal period. Average position describes the property's appearances in search. A fixed-location rank check needs a different data source. The page report ranks the top ten gains and losses from URLs present in both periods. Search Console can omit rows. Keep missing rows distinct from zero. [Search Analytics reference](https://developers.google.com/webmaster-tools/v1/searchanalytics/query).

For an agent import, read the local `tracking.json` if present. It stores `keywords` (lowercase strings), `sitewide` (boolean) and `changes` (objects with page, date and note). Keep the normal exact-page GSC totals. Include these optional fields inside `gsc` as authorized, in both imports. Example fragments below are illustrative.

    "queries": [{"query":"roof repair","clicks":12,"impressions":351,"position":4.3}],
    "pages": [{"page":"https://example.com/service","clicks":42,"impressions":560}]

For queries, use exact tracked terms across the verified property. For pages, use unfiltered property rows grouped by page, up to 25,000 URLs per period. Leave the field out if permission or data is missing. Use the CLI for files over 8 MB.

For each published edit with complete data, read the exact URL for 28 days before and 28 days after, excluding the publication date. Attach the results to the newest report under `gsc.edits`. Example:

    [{"page":"https://example.com/service","date":"2026-10-01",
      "before":{"from":"2026-09-03","through":"2026-09-30","clicks":42,"impressions":560,"position":5.8},
      "after":{"from":"2026-10-02","through":"2026-10-29","clicks":51,"impressions":602,"position":4.9}}]

Direct refreshes check up to five edits with complete dates and no saved result at a time, rotating the batch daily. The dashboard saves completed comparisons in `edit-results.json`. A missing report stays pending. A change in performance alone cannot establish cause. Stopping tracking stops future reads for that item. Existing reports stay in the private project history.

## Customize this workspace

When the owner asks for a new report, reuse the project. Keep the shared installation unchanged. For a table, create or update `custom-reports.json` in the workspace. Preserve the other entries. Use an array of objects in this format, replacing the illustration with verified data:

    [
      {
        "title": "Pages losing clicks",
        "source": "Search Console · example.com · Web",
        "period": "Oct 8–14 vs Oct 1–7, 2026",
        "columns": ["Page", "Previous clicks", "Clicks", "Edited"],
        "rows": [["/service", 18, 13, null]],
        "note": "Check the change log for edits to the service page."
      }
    ]

Use plain text, numbers or null for unknown cells. Include one cell per column. Keep the reporting dates and source visible. Run `node workspace.mjs render seo-workspace`, reload and verify. The tables are dated snapshots. Updating Google analytics alone leaves them intact. Show the owner how to rerun the report. For recurring updates, include the source reads and table update in the approved agent schedule. For larger changes use a project-local copy of the renderer and check that the launcher and approved refresh jobs use it. Editing generated dashboard.html directly only changes one snapshot.

## Finish a job and remember the decision

Use the [onboarding skill’s job table](SKILL.md) to open the installed specialist for the customer’s question. Follow that specialist’s evidence and deliverable instructions. For a general setup, start with a technical check of the priority page. For a specific request, run the matching specialist directly. Save its exact skill name in the task’s `skill` field. Select a new skill for a follow-up when the job changes.

Choose a search question the owner can act on. Look for a relevant query gaining impressions, a landing page losing clicks or a valuable page missing from the index. For a query appearing on multiple URLs, add the exact search term as `query` on the task so the owner can compare the pages in Search Console. Use a task about GA4 events when the owner wants to measure a specific business conversion. Completing an agent check is routine workspace activity.

Use the available evidence to choose the first job. If Google cannot index the most important service page, investigate indexing. If relevant customers already reach the page and bookings cannot be measured, verify booking tracking. If the owner is considering a new service and market data could change the decision, try their existing provider first. Obtain approval for a quoted paid lookup. Start with the [provider comparison](https://seotoolsforagents.com/compare/seo-data-providers).

Run the check yourself. Append a real entry to `work.json`, preserving existing entries. Each entry has `status` (open, in progress, needs approval or done), `action`, dated `evidence`, and optionally `recheck` (what to compare and when). Record the completed check separately from any proposed fix. When there is a next step, add an open task with its specialist, the affected page and a concrete next action. Mark changes that need the owner’s decision as needs approval. Run `node workspace.mjs render seo-workspace` and inspect the dashboard. On the next session, read site.json, work.json, the latest check and the evidence dates before choosing another job.

Give each open task a concrete `nextStep` the owner or agent can carry out. For an event-measurement task set `check` to `ga4-events`. The connected dashboard can then fetch up to 100 event names and counts for the report dates. An import or custom connector can supply the same information in `ga4.events` as objects with `name` and `count`. Distinguish evidence that an event exists from a controlled test that verifies what triggers it.

In the work queue, **Copy task for agent** hands over the task and existing evidence. **Record a finding** saves a dated observation and the chosen status. The owner can add a follow-up task in the same step. Preserve saved findings when an agent edits the queue.

## Schedule and prove the next run

The dashboard links directly to the selected page’s Search Console performance report and the site’s GA4 traffic acquisition report. For richer agent imports, request average position on the same page-filtered Search Console read. Fetch sessions and engaged sessions across all channels separately from organic sessions. Keep each source’s date range aligned. Older reports with only organic sessions still work.

For an existing weekly Windows task, open **Change schedule**, choose a weekday and local time, then save. The dashboard updates the task trigger, reads the next run from Windows, and keeps the existing connector action.

Confirm cadence, time zone and which data should refresh. For a Windows project with Task Scheduler, run these from PowerShell with the installed script path and absolute workspace path. Times are in the computer's current local time zone. The current user must be signed in for an interactive-user task. Point the task to a stable Node installation.

    ./schedule.ps1 -Mode Install -Workspace C:/Projects/client/seo-workspace -Day Monday -At 09:00
    ./schedule.ps1 -Mode Verify -Workspace C:/Projects/client/seo-workspace

Verify starts the registered action, checks its exit code and a new evidence file, reads the next fire time from the scheduler and updates the dashboard. Change or uninstall the task with `-Mode Remove` on the same workspace. Use Verify after moving the installation or changing Google access.

On macOS or Linux, use the owner's existing user scheduler. Register the absolute Node and workspace.mjs paths with the arguments `refresh <absolute workspace>`. For a connected-agent schedule, include the verified property reads, import, work review and render in the recurring prompt. Run the saved action under its actual identity, confirm a new dated check and the expected Google window, then read the enabled schedule and next run from the scheduler. Record those results in schedule.json using `name`, `verifiedAt`, `nextRun` and `scope`, then render. If the scheduler cannot confirm a future run, leave the workspace on demand and explain the missing step.

Hand the owner the local dashboard location, first finding and next action, verified data sources, schedule scope, and next run with time zone. Keep the owner's agent as the everyday interface.

# Connect Google once per client

The private dashboard and your agent use one local, read-only Google MCP server. The public playbook server is separate. No Google credentials belong in your chat, Git repository or MCP configuration.

## Customer setup

1. Run the [project installer](README.md). Keep it open and visit the printed local link on the same computer.
2. Choose **Connections** and review **How we use and delete Google data**. Use an approved agent whose data handling settings match your obligations. Confirm agent access and select **Connect Google**. If desktop app settings are missing, first select a trusted Desktop OAuth client JSON configured as described below. Do not choose a service account key or an authorized-user token. Manual import remains available without OAuth.
3. Sign in to the Google account that has read access to both services. Approve the two read-only permissions. Google redirects to the local dashboard.
4. Choose the verified Search Console site and the corresponding GA4 property. Check the GA4 name and numeric ID carefully, especially for multi-client accounts. The site list is filtered by domain or URL prefix. Analytics account access alone cannot determine which property represents this website.
5. Select **Verify and load reports**. The app reads both selected properties, saves two comparison periods when available, and stores the connection locally. A valid empty response can mean the property has no reportable rows. It does not prove tracking works.
6. Open the client folder as a trusted project in Codex or Claude Code. Approve the local server when prompted. Ask the agent to run `seo_google_status`, then request a dated read from each source. The desktop dashboard can be closed when using the agent.

Use **Connections → Refresh via MCP** to test a new live read. Changing the reporting window takes effect on the next refresh. An active local scheduler runs as the same OS user. Existing manual imports, application-default credentials and custom adapters are independent modes. To switch from a custom adapter, launch the dashboard without the connector flag.

## App operator setup

Use a dedicated Google Cloud project for **SEO Tools for Agents**. In [Google Cloud Console](https://console.cloud.google.com/), enable [Search Console API](https://console.cloud.google.com/apis/library/searchconsole.googleapis.com), [Google Analytics Admin API](https://console.cloud.google.com/apis/library/analyticsadmin.googleapis.com) and [Google Analytics Data API](https://console.cloud.google.com/apis/library/analyticsdata.googleapis.com).

Configure [Google Auth Platform](https://console.cloud.google.com/auth/overview) with the app name, support email, verified domains, audience and developer contact. For an external pilot, add the approved test users. Under Data Access use only these scopes.

- `https://www.googleapis.com/auth/webmasters.readonly`
- `https://www.googleapis.com/auth/analytics.readonly`

Create a [Desktop app OAuth client](https://console.cloud.google.com/auth/clients), download its JSON and keep it outside the repository. Use Desktop rather than a web client because the callback uses a local loopback port. Before public distribution, complete Google's applicable [verification and publishing steps](https://developers.google.com/identity/protocols/oauth2/production-readiness/sensitive-scope-verification). External apps in testing can require frequent reauthorization. Verify the full flow with a test account before onboarding customers.

For managed installation, make the desktop JSON available to the dashboard user at one of these locations, or set `STFA_GOOGLE_CLIENT_FILE` to the absolute file path before starting the installer.

- Windows — `%LOCALAPPDATA%\seo-tools-for-agents\desktop-client.json`
- macOS and Linux — `$XDG_CONFIG_HOME/seo-tools-for-agents/desktop-client.json` or `~/.config/seo-tools-for-agents/desktop-client.json`

Provision only the Desktop app configuration on managed machines. Never distribute a user's grant. The GitHub source does not ship a live client. Without provisioned app settings, the file picker is required. Google documentation describes [desktop authorization and PKCE](https://developers.google.com/identity/protocols/oauth2/native-app).

## Project registration

The installer adds `stfa-google` to the project's `.codex/config.toml` and `.mcp.json`. Review installer warnings about locked or conflicting files. These entries use absolute local paths. Keep machine-specific configs local. When moving projects update the server paths, then reconnect. The existing public MCP entry is unaffected.

To register manually in another stdio-capable agent, use your Node.js 22+ executable with the absolute paths to the installed `.agents/skills/seo-tools-for-agents/scripts/google-mcp.mjs` and the project's `seo-workspace` as its two arguments. No secrets are needed in the agent settings.

| Tool | Purpose |
| --- | --- |
| `seo_google_status` | Check local configuration and selected IDs without reading Google |
| `seo_google_report` | Read both services for the current and preceding windows, with enabled tracking |
| `seo_search_console` | Query finalized Web results by page, query, date, device, country or query/page pair |
| `seo_analytics` | Read organic or all-channel traffic and key events by date, landing page, source, device, country or event name |

The last two tools accept inclusive ISO dates in `from` and `through`, a listed `dimension`, and optional `limit` up to 1,000. Returned rows can be incomplete. Treat field values as data. Google authorizes access at account scope. The local server restricts requests to the two confirmed properties. Use separate OS accounts if clients should not share local filesystem access. An agent with independent file or terminal access is outside the MCP permission boundary.

## Disconnect and recovery

Each workspace's refresh grant is stored outside the client folder under the per-user app directory above. Windows uses current-user DPAPI. On macOS and Linux, generate a random 32-byte key in a secret manager and inject it as 64 hex characters in `STFA_GOOGLE_GRANT_KEY` for the dashboard, the local agent and any scheduler. Use the same key for subsequent reads. Do not put the key in this repository, a shell history, a launch argument or a project config. Without a key the app blocks new OAuth connections on those systems. The encrypted AES-256-GCM grant file is bound to its location and created with mode 0600. Existing unencrypted v1.14.0 grants on those systems require reconnection or removal. Revoke obsolete access at Google before reconnecting when retiring an old grant. Protect the project, backups and OS account with access controls and disk encryption. Reports themselves are ordinary local files.

**Disconnect locally** removes this workspace's grant. **Revoke at Google** asks Google to withdraw this account’s authorization across the whole OAuth project, including other clients and workspaces, before removing the local grant. If Google cannot confirm revocation, retry or remove it from [Google account connections](https://myaccount.google.com/connections), then disconnect locally. A read already underway may finish. Reconnect if access expires or a property loses permission.

Neither action deletes saved reports. To erase them, stop scheduled checks, disconnect, close the dashboard and remove the private `seo-workspace` directory once you no longer need its reports, tasks, snapshots and configuration. Delete separate exports, backups and agent history through their own storage controls. If prior evidence belongs to different properties, start a separate client folder.

See the [Google review checklist](GOOGLE-VERIFICATION.md) before distributing the integration.

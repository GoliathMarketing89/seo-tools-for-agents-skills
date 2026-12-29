# SEO Tools for Agents Skills

Six free, MIT-licensed skills from Goliath Marketing for technical SEO, keyword research, content planning, performance reporting, and AI search visibility (AEO). Use them with Codex, Claude Code or another agent that can run local commands.

On the first run, ask your agent to [build your private dashboard](skills/seo-tools-for-agents/LOCAL-SETUP.md). See the next decision, compare two reporting periods and explore daily search clicks. To add a report, describe it in **Customize** and paste the request into your agent. Each client’s reports stay in their workspace.

[Codex setup guide](https://seotoolsforagents.com/guides/codex-seo-setup) · [How SEO Tools for Agents works](https://seotoolsforagents.com/how-it-works)

The **Search reports** section tracks keywords, compares pages by clicks or impressions and checks performance before and after published changes. Use your own Search Console data through verified imports or an authorized local Google connection.

## Install a client dashboard from GitHub

With Git and Node.js 22+ installed, run these commands in a local projects folder. Replace the client folder, priority URL and goal.

```sh
git clone https://github.com/GoliathMarketing89/seo-tools-for-agents-skills.git
cd seo-tools-for-agents-skills
node install.mjs ../my-client https://example.com/service "Increase qualified bookings"
```

Open the printed loopback URL. This copies all six skills into the client's `.agents/skills`, builds a private `seo-workspace/dashboard.html` and starts the interactive dashboard. The six initial milestones are proposals. Review them with your agent. The installer needs no package downloads, tracking scripts, public host or GitHub account for the customer. Keep the project outside your site's publish directory. Stop with Ctrl+C. To reopen from the client folder, run `node .agents/skills/seo-tools-for-agents/scripts/workspace.mjs serve seo-workspace`.

Open **Connections → Connect Google**. Select a Search Console site and a GA4 property, then verify the first report. The local `stfa-google` MCP server shares that read-only connection with your project agent. Reopen the trusted project and allow the server when prompted. Without a preconfigured Google app, supply a Google Desktop OAuth client JSON first. [Google setup and troubleshooting](GOOGLE.md) covers the app, scopes, agent configuration, storage and disconnect. You can still import reports or use an existing adapter without signing in.

The installer writes project-level Codex and Claude Code configuration. It does not register a global MCP server. Existing settings are preserved. Updating an unmodified 1.13 installation uses the same installer command and keeps reports and tasks. Back up customizations before upgrading.

Use **Overview** to find pages and queries with impressions but no clicks, positions 4–20 or lost clicks. Create a task from the row, assign a due date in **90-day plan**, and record evidence in **Work log**. The **Timeline** groups upcoming work by 30-day period. **SEO tools** includes a direct HTTP check and tasks for the six installed skills.

## Install in Codex

Clone this repository, then install the local plugin from the repository directory.

```sh
git clone https://github.com/GoliathMarketing89/seo-tools-for-agents-skills.git
cd seo-tools-for-agents-skills
codex plugin marketplace add .
codex plugin add seo-tools-for-agents@goliath-seo
```

Keep this folder in place. Open a new Codex chat in the project you want to check, type `$seo-tools-for-agents:seo-tools-for-agents`, and add your website and task. The plugin includes the six skills and the public playbook directory. Search Console, GA4, and research data connect separately through accounts you authorize.

### Install the skills in one project

Copy the six folders from [`skills/`](skills/) into `.agents/skills/` inside your project. Keep each folder and its supporting files intact. For example, the technical audit skill should be at `.agents/skills/seo-technical-audit/SKILL.md`. Open that project in Codex and type `$` to select a skill. This route also works without installing the plugin.

### Use another Agent Skills client

Follow your client’s instructions for [Agent Skills](https://agentskills.io/specification) or install from your local clone with the [Skills CLI](https://github.com/vercel-labs/skills). For Cursor, run this from the project you want to work on.

```sh
npx skills add <path-to-this-clone> --agent cursor --skill '*' --yes
```

## Run your first check

Start with `seo-tools-for-agents` for each new client. It sets up that client’s workspace, then selects one of the five specialist skills based on the goal and evidence. A typical acquisition project moves from checking an important page to researching its queries, planning improvements, and measuring results. A question about ChatGPT citations goes straight to the AI visibility skill. On later visits, the dashboard’s **Copy task for agent** prompt carries the work forward.

For an ongoing system, tell your local agent: “Set up SEO for my site on this computer. Build my dashboard, verify my data, do the first job, and test the schedule we agree on.” The [local setup workflow](skills/seo-tools-for-agents/LOCAL-SETUP.md) includes the runnable dashboard and Windows scheduler. Your site evidence and decisions stay in your project.

Start with one public page you manage. Paste this into the chat after selecting the onboarding skill.

> Run a read-only SEO check for [exact URL]. Check whether the page loads, what canonical and indexing instructions it declares, and whether Google has indexed it if Search Console is connected. Report the exact URL, what you verified, the source, the date, and one next check. If private data is unavailable, run the public checks you can and leave the index verdict unknown. Ask before changing the site.

A useful result separates what the page serves from what Google recorded. Check one item yourself before acting on it. For an AEO follow-up, select the AI visibility skill and give it one customer question. Have it record the answer surface, date, brand mention, and linked citation separately. If you are practicing without connectors, use the [SEO and AEO replay pack](https://seotoolsforagents.com/examples/codex-seo-first-checks.json).

## Included skills

| Job | Skill | Website workflow |
| --- | --- | --- |
| Set up your SEO agent | [`seo-tools-for-agents`](skills/seo-tools-for-agents/SKILL.md) | [Open workflow](https://seotoolsforagents.com/connect) |
| Audit a page or site | [`seo-technical-audit`](skills/seo-technical-audit/SKILL.md) | [Open workflow](https://seotoolsforagents.com/playbooks/indexing-triage) |
| Research keywords and competitors | [`seo-keyword-research`](skills/seo-keyword-research/SKILL.md) | [Open workflow](https://seotoolsforagents.com/workflows/map-queries-to-pages) |
| Plan or refresh content | [`seo-content-planning`](skills/seo-content-planning/SKILL.md) | [Open workflow](https://seotoolsforagents.com/playbooks/content-refresh) |
| Report on SEO performance | [`seo-performance-report`](skills/seo-performance-report/SKILL.md) | [Open workflow](https://seotoolsforagents.com/workflows/write-a-weekly-seo-report) |
| Measure visibility in AI answers | [`seo-ai-visibility`](skills/seo-ai-visibility/SKILL.md) | [Open workflow](https://seotoolsforagents.com/playbooks/ai-search-visibility) |

The [catalog](catalog.json) maps the packaged skills to website workflows.

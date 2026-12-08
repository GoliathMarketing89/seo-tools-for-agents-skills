import { readFileSync } from "node:fs";
import { queueRevision } from "./work-queue.mjs";

const css = readFileSync(new URL("./dashboard.css", import.meta.url), "utf8");
const client = readFileSync(new URL("./dashboard-client.js", import.meta.url), "utf8");
const esc = value => String(value).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
function time(value, dayOnly = false) {
  const date = new Date(value);
  if (!Number.isFinite(date.valueOf())) return esc(value);
  const opts = dayOnly ? {dateStyle:"medium",timeZone:"UTC"} : {year:"numeric",month:"short",day:"numeric",hour:"numeric",minute:"2-digit",timeZoneName:"short"};
  return `<time datetime="${esc(value)}">${esc(date.toLocaleString("en-US",opts))}</time>`;
}
const metric = (label, value) => `<div class="metric"><strong>${value == null ? "—" : esc(value.toLocaleString("en-US"))}</strong><span>${label}</span></div>`;
function reportCards(site, evidence) {
  const {gsc, ga4} = evidence || {};
  const page = new URL(site.page);
  const homepage = page.pathname === "/" && !page.search;
  const search = new URL("https://search.google.com/search-console/performance/search-analytics");
  if (site.searchConsoleProperty) search.searchParams.set("resource_id", site.searchConsoleProperty);
  search.searchParams.set("page", "!" + page.href);
  const params = new URLSearchParams({r:"lifecycle-traffic-acquisition-v2",collectionId:"life-cycle"});
  if (evidence) {
    const from = evidence.from.replaceAll("-", "");
    const through = evidence.through.replaceAll("-", "");
    search.searchParams.set("start_date", from);
    search.searchParams.set("end_date", through);
    params.set("params", "_u.date00=" + from + "&_u.date01=" + through);
  }
  const analyticsUrl = site.ga4Property ? "https://analytics.google.com/analytics/web/#/p" + encodeURIComponent(site.ga4Property) + "/reports/explorer?" + params : "https://analytics.google.com/";
  const stats = [];
  if (gsc?.impressions > 0) stats.push((100*gsc.clicks/gsc.impressions).toLocaleString("en-US",{maximumFractionDigits:1}) + "% click-through rate");
  if (gsc?.position != null) stats.push("Average position " + gsc.position.toFixed(1));
  const searchNote = !gsc ? "Waiting for a page report." : gsc.status === "no rows" ? "No search activity reported for this page." : stats.join(" · ");
  const traffic = [];
  if (ga4?.totalSessions != null) traffic.push(metric("Sessions", ga4.totalSessions),metric("Engaged sessions",ga4.engagedSessions));
  if (ga4?.organicSessions != null) traffic.push(metric("Organic search sessions",ga4.organicSessions));
  const trafficNote = !ga4 ? "Waiting for a traffic report." : ga4.totalStatus === "no rows" ? "No sessions reported across the site for this period." : ga4.status === "no rows" ? "No organic search sessions reported for this period." : "";
  return `<div class="sources">
    <a class="source" href="${esc(search.href)}" target="_blank" rel="noopener noreferrer">
      <h3>Google Search Console</h3><p class="context">${homepage ? "Homepage" : "Page"} · ${esc(page.host + page.pathname + page.search)}</p>
      <div class="metrics">${metric("Impressions",gsc?.impressions)}${metric("Clicks",gsc?.clicks)}</div>
      <p class="note">${esc(searchNote)}</p><span class="report-link">Open search performance ↗</span>
    </a>
    <a class="source analytics" href="${esc(analyticsUrl)}" target="_blank" rel="noopener noreferrer">
      <h3>Google Analytics</h3><p class="context">All pages · ${esc(page.host)}</p>
      <div class="metrics">${traffic.join("")}</div><p class="note">${trafficNote}</p>
      <span class="report-link">Open traffic acquisition ↗</span>
    </a></div>`;
}

function scheduleCard(schedule, mode, address) {
  const date = new Date(schedule?.nextRun);
  if (!Number.isFinite(date.getTime())) return '<section class="panel schedule" id="schedule"><h2>Next scheduled check</h2><p>No check scheduled.</p></section>';
  const days = ["Sunday","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"];
  const localTime = [date.getHours(),date.getMinutes()].map(v=>String(v).padStart(2,"0")).join(":");
  const options = days.map((day,i)=>`<option${i === date.getDay() ? " selected" : ""}>${day}</option>`).join("");
  const canEdit = process.platform === "win32" && /^STFA-local-[A-F0-9]{20}$/.test(schedule.name);
  const form = `<details id="edit-schedule"><summary>Change schedule</summary><form>
    <label>Every week on <select name="day">${options}</select></label>
    <label>Time · ${esc(Intl.DateTimeFormat().resolvedOptions().timeZone)} <input type="time" name="at" value="${localTime}" required></label>
    <button type="submit">Save schedule</button></form></details>`;
  const editor = mode === "snapshot" ? `<a href="${esc(address)}#schedule">Change schedule</a>` : form;
  const next = date > new Date() ? time(schedule.nextRun) : "Next run awaiting confirmation";
  return `<section class="panel schedule" id="schedule"><div><h2>Next scheduled check</h2><p class="next-time">${next}</p></div>
    ${canEdit ? editor : ""}<p id="schedule-feedback" role="status"></p></section>`;
}

function codexHandoff(prompt) {
  return `<div class="handoff"><button type="button" class="secondary" data-copy>Copy task for Codex</button>
    <textarea hidden readonly aria-label="Task for Codex">${esc(prompt)}</textarea><span class="note" role="status"></span></div>`;
}

function workItem(job, index, {site, evidence, mode, address, current}, revision) {
  const id = "task-" + index;
  const active = job.status !== "done";
  const eventsJob = job.check === "ga4-events" && site.ga4Property;
  const canRead = eventsJob && (mode === "connector" || mode === "google");
  const next = job.nextStep || job.recheck || "Use the project’s connected tools to check the evidence for this task.";
  const findings = (job.findings || []).map(f => `<p class="note"><b>Finding · ${time(f.at)}</b><br>${esc(f.text)}</p>`).join("");
  const prompt = [
    "Continue the SEO work in my local project for " + site.page + ".",
    "Goal: " + site.goal, "Task: " + job.action, "Existing evidence: " + job.evidence,
    ...((job.findings || []).slice(-3).map(f => "Recorded finding: " + f.text)),
    "Next step: " + next, job.recheck && "Verify: " + job.recheck,
    eventsJob && "Use the existing GA4 connection for property " + site.ga4Property + ". Compare event names and dates with the completion path and saved check. If a controlled test falls outside the reporting window, use Realtime or record when to recheck.",
    "Run the available read-only checks yourself. Record the dated finding against this task in work.json, preserve other entries, and render the dashboard. Mark it done only when you have evidence. Queue the next concrete action if work remains; ask before making a tracking or site change.",
  ].filter(Boolean).join("\n");
  const events = evidence?.ga4?.events;
  const report = eventsJob ? `<div class="event-results" aria-live="polite">${Array.isArray(events) ? `<p><b>GA4 events</b> · ${time(evidence.from,true)} – ${time(evidence.through,true)}</p>
    ${events.length ? `<table><thead><tr><th>Event</th><th>Count</th></tr></thead><tbody>${events.map(e=>`<tr><td>${esc(e.name)}</td><td>${esc(e.count.toLocaleString())}</td></tr>`).join("")}</tbody></table>` : "<p>No events reported in this window.</p>"}${events.length === 100 ? "<p>Showing the 100 most frequent events.</p>" : ""}` : ""}</div>` : "";
  const source = eventsJob ? `<a href="https://analytics.google.com/analytics/web/#/p${esc(encodeURIComponent(site.ga4Property))}/reports/explorer?r=top-events" target="_blank" rel="noopener noreferrer">Open GA4 Events ↗</a>` : "";
  const localCheck = eventsJob && current ? `<details><summary>Inspect the latest local page check</summary><p>${time(current.at)} · ${esc(current.observed)}</p><p>This records a page check on this computer. To verify first-time setup, trace a new run and check for the corresponding event in <a href="https://analytics.google.com/analytics/web/#/p${esc(encodeURIComponent(site.ga4Property))}/realtime/overview" target="_blank" rel="noopener noreferrer">GA4 Realtime ↗</a>.</p></details>` : "";
  const form = mode === "snapshot" ? `<a href="${esc(address)}#${id}">Record a finding in the live dashboard →</a>` :
    `<details class="outcome"><summary>Record a finding</summary><form data-index="${index}" data-revision="${revision}">
    <label>What did you find?<textarea name="finding" required maxlength="2000" rows="2"></textarea></label>
    <label>Task status<select name="status"><option value="open">Keep open</option><option value="needs approval"${job.status === "needs approval" ? " selected" : ""}>Needs approval</option><option value="done">Mark complete</option></select></label>
    <label>Next task (optional)<input name="nextTask" maxlength="240"></label>
    <button type="submit">Save finding</button><p role="status"></p></form></details>`;
  const action = canRead ? '<button type="button" data-events>Check GA4 events</button>' : "";
  return `<article id="${id}" class="workitem" data-status="${esc(job.status)}">
    <span class="badge ${job.status === "done" ? "done" : job.status === "needs approval" ? "approval" : ""}">${esc({"open":"Open","needs approval":"Needs approval","done":"Done"}[job.status])}</span>
    <h3>${esc(job.action)}</h3><p>${esc(job.evidence)}</p>${findings}
    ${active ? `<p class="next-step"><b>Next step</b> · ${esc(next)}</p><div class="task-actions">${action}${codexHandoff(prompt)}${source}</div>
    <p class="task-feedback note" role="status"></p>${report}${localCheck}${form}` : (job.recheck ? `<p class="note"><b>Follow-up</b> · ${esc(job.recheck)}</p>` : "")}</article>`;
}

export function dashboard({site, evidence, jobs, checks, schedule, mode, address}) {
  const original = jobs;
  const revision = queueRevision(jobs);
  const page = new URL(site.page);
  const pageName = page.pathname === "/" && !page.search ? "Homepage" : page.pathname + page.search;
  const current = checks[0];
  const priority = {"needs approval":0, open:1, done:2};
  jobs = [...jobs].sort((a,b) => priority[a.status] - priority[b.status]);
  const ready = jobs.find(job => job.status !== "done");
  const failedPage = current && (current.status == null || current.status >= 400);
  const focus = failedPage ? "The last check could not open " + pageName : ready?.action;

  const period = evidence ? time(evidence.from,true) + " – " + time(evidence.through,true) : "Waiting for the first Google report";
  const entries = jobs.map(job => workItem(job, original.indexOf(job), {site,evidence,mode,address,current}, revision)).join("");
  const nextPrompt = "Choose and run the next SEO check for " + site.page + " toward this goal: " + site.goal + ". Read the local work queue and recent search evidence, avoid repeating completed checks, and save a dated finding and next action in work.json. Render the dashboard.";
  const buttons = mode === "snapshot" ? `<a class="btn" href="${esc(address)}#analytics">Open live analytics →</a>` : mode === "import" ? '<button id="import-report" type="button">Import agent report</button><input id="report" hidden type="file" accept=".json,application/json">' : '<button id="refresh" type="button"><span aria-hidden="true">↻</span> Refresh analytics</button>';
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>SEO workspace · ${esc(new URL(site.page).hostname)}</title><style>${css}</style></head><body data-mode="${esc(mode)}">
  <header class="mast"><div class="wrap"><div class="bar"><span class="wordmark"><span aria-hidden="true" class="mark">↗</span>SEO Tools for Agents</span><nav aria-label="Workspace"><a href="#analytics">Analytics</a><a href="#work">Work queue</a><a href="#schedule">Schedule</a></nav></div><div class="intro"><h1>${esc(new URL(site.page).hostname)}</h1><p>${esc(site.goal)}</p></div></div></header>
  <main class="wrap body"><details class="priority" id="page"><summary>Priority page <strong>${esc(pageName)}</strong></summary><p>The main page we’re working on is <a href="${esc(site.page)}">${esc(site.page)}</a>.</p></details>
  ${focus ? `<section class="focus"><span class="label">${ready?.status === "needs approval" && !failedPage ? "Your approval is needed" : "Next action"}</span><h2>${esc(focus)}</h2>${failedPage ? '<a href="#page">View page →</a>' : `<a class="btn" data-start href="#task-${original.indexOf(ready)}">${ready.check === "ga4-events" && site.ga4Property && ["connector","google"].includes(mode) ? "Check GA4 events" : "Start this task"} →</a>`}</section>` : ""}
  <section class="panel" id="analytics"><div class="head"><div><h2>Search performance</h2><p class="sub">${period}</p></div><div class="controls">${buttons}</div></div><div id="feedback" role="status" aria-live="polite"></div>
  ${mode === "snapshot" ? `<details><summary>How to refresh this snapshot</summary><p>Open the live dashboard on this computer to update analytics. If it is closed, ask your agent to start it with the project’s Google connection.</p></details>` : ""}
  ${reportCards(site, evidence)}
  ${current?.googleError ? `<p class="tip">Last scheduled or page refresh reported a Google error · ${esc(current.googleError)}</p>` : ""}</section>
  <section class="panel" id="work"><div class="head"><div><h2>Work queue</h2><p class="sub">${jobs.filter(j=>j.status==="open").length} open · ${jobs.filter(j=>j.status==="needs approval").length} awaiting approval · ${jobs.filter(j=>j.status==="done").length} done</p></div>
  <select aria-label="Filter work by status" id="filter"><option value="all">All work</option><option value="open">Open</option><option value="needs approval">Needs approval</option><option value="done">Done</option></select></div>${entries}<p class="empty note" id="empty" ${jobs.length ? "hidden" : ""}>${jobs.length ? "No work matches this filter." : "Your agent can record its first finding and follow-up here."}</p></section>
  ${!ready ? `<section class="panel"><h2>Choose the next SEO check</h2>${codexHandoff(nextPrompt)}</section>` : ""}
  ${scheduleCard(schedule, mode, address)}
  <footer>SEO Tools for Agents · Local workspace</footer></main><script>${client}</script></body></html>`;
}

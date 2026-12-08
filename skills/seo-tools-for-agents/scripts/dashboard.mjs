import { readFileSync } from "node:fs";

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

export function dashboard({site, evidence, jobs, checks, schedule, mode, address}) {
  const page = new URL(site.page);
  const pageName = page.pathname === "/" && !page.search ? "Homepage" : page.pathname + page.search;
  const current = checks[0];
  const priority = {"needs approval":0, open:1, done:2};
  jobs = [...jobs].sort((a,b) => priority[a.status] - priority[b.status]);
  const ready = jobs.find(job => job.status !== "done");
  const failedPage = current && (current.status == null || current.status >= 400);
  const focus = failedPage ? "The last check could not open " + pageName : ready?.action;
  const focusLink = failedPage || !ready ? "#page" : "#work";
  const period = evidence ? time(evidence.from,true) + " – " + time(evidence.through,true) : "Waiting for the first Google report";
  const entries = jobs.map(job => `<article class="workitem" data-status="${esc(job.status)}"><span class="badge ${job.status === "done" ? "done" : job.status === "needs approval" ? "approval" : ""}">${esc({"open":"Open","needs approval":"Needs approval","done":"Done"}[job.status])}</span><h3>${esc(job.action)}</h3><p>${esc(job.evidence)}</p>${job.recheck ? `<p class="note"><b>Follow-up</b> · ${esc(job.recheck)}</p>` : ""}</article>`).join("");
  const buttons = mode === "snapshot" ? `<a class="btn" href="${esc(address)}#analytics">Open live analytics →</a>` : mode === "import" ? '<button id="import-report" type="button">Import agent report</button><input id="report" hidden type="file" accept=".json,application/json">' : '<button id="refresh" type="button"><span aria-hidden="true">↻</span> Refresh analytics</button>';
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>SEO workspace · ${esc(new URL(site.page).hostname)}</title><style>${css}</style></head><body data-mode="${esc(mode)}">
  <header class="mast"><div class="wrap"><div class="bar"><span class="wordmark"><span aria-hidden="true" class="mark">↗</span>SEO Tools for Agents</span><nav aria-label="Workspace"><a href="#analytics">Analytics</a><a href="#work">Work queue</a><a href="#schedule">Schedule</a></nav></div><div class="intro"><h1>${esc(new URL(site.page).hostname)}</h1><p>${esc(site.goal)}</p></div></div></header>
  <main class="wrap body"><details class="priority" id="page"><summary>Priority page <strong>${esc(pageName)}</strong></summary><p>The main page we’re working on is <a href="${esc(site.page)}">${esc(site.page)}</a>.</p></details>
  ${focus ? `<section class="focus"><span class="label">${ready?.status === "needs approval" && !failedPage ? "Your approval is needed" : "Next action"}</span><h2>${esc(focus)}</h2><a href="${focusLink}">${focusLink === "#work" ? "Review the evidence" : "View page"} →</a></section>` : ""}
  <section class="panel" id="analytics"><div class="head"><div><h2>Search performance</h2><p class="sub">${period}</p></div><div class="controls">${buttons}</div></div><div id="feedback" role="status" aria-live="polite"></div>
  ${mode === "snapshot" ? `<details><summary>How to refresh this snapshot</summary><p>Open the live dashboard on this computer to update analytics. If it is closed, ask your agent to start it with the project’s Google connection.</p></details>` : ""}
  ${reportCards(site, evidence)}
  ${current?.googleError ? `<p class="tip">Last scheduled or page refresh reported a Google error · ${esc(current.googleError)}</p>` : ""}</section>
  <section class="panel" id="work"><div class="head"><div><h2>Work queue</h2><p class="sub">${jobs.filter(j=>j.status==="open").length} open · ${jobs.filter(j=>j.status==="needs approval").length} awaiting approval · ${jobs.filter(j=>j.status==="done").length} done</p></div>
  <select aria-label="Filter work by status" id="filter"><option value="all">All work</option><option value="open">Open</option><option value="needs approval">Needs approval</option><option value="done">Done</option></select></div>${entries}<p class="empty note" id="empty" ${jobs.length ? "hidden" : ""}>${jobs.length ? "No work matches this filter." : "Your agent can record its first finding and follow-up here."}</p></section>
  ${scheduleCard(schedule, mode, address)}
  <footer>SEO Tools for Agents · Local workspace</footer></main><script>${client}</script></body></html>`;
}

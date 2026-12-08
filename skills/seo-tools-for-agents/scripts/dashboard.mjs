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
function sourceNote(source, scope) {
  if (!source) return "Waiting for a verified report.";
  if (source.status === "no rows") return "Google returned no matching rows for this period.";
  return scope;
}

export function dashboard({site, evidence, jobs, checks, schedule, mode, savedAt, address}) {
  const {gsc,ga4} = evidence || {};
  const current = checks[0];
  const priority = {"needs approval":0, open:1, done:2};
  jobs = [...jobs].sort((a,b) => priority[a.status] - priority[b.status]);
  const ready = jobs.find(job => job.status !== "done");
  const failedPage = current && (current.status == null || current.status >= 400);
  const focus = failedPage ? "Check why the priority page is unavailable" : ready?.action || current?.next || "Run the first priority page check";
  const focusLink = failedPage || !ready ? "#page" : "#work";
  const period = evidence ? time(evidence.from,true) + " – " + time(evidence.through,true) : "Waiting for the first Google report";
  const entries = jobs.map(job => `<article class="workitem" data-status="${esc(job.status)}"><span class="badge ${job.status === "done" ? "done" : job.status === "needs approval" ? "approval" : ""}">${esc({"open":"Open","needs approval":"Needs approval","done":"Done"}[job.status])}</span><h3>${esc(job.action)}</h3><p>${esc(job.evidence)}</p>${job.recheck ? `<p class="note"><b>Follow-up</b> · ${esc(job.recheck)}</p>` : ""}</article>`).join("");
  const pageStatus = current?.status == null ? "Request failed" : current.status >= 400 ? "Page returned an error" : current.status >= 300 ? "Page redirected" : "Page responded";
  const buttons = mode === "snapshot" ? `<a class="btn" href="${esc(address)}#analytics">Open live analytics →</a>` : mode === "import" ? '<button id="import-report" type="button">Import agent report</button><input id="report" hidden type="file" accept=".json,application/json">' : '<button id="refresh" type="button"><span aria-hidden="true">↻</span> Refresh analytics</button>';
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>SEO workspace · ${esc(new URL(site.page).hostname)}</title><style>${css}</style></head><body data-mode="${esc(mode)}">
  <header class="mast"><div class="wrap"><div class="bar"><span class="wordmark"><span aria-hidden="true" class="mark">↗</span>SEO Tools for Agents</span><nav aria-label="Workspace"><a href="#analytics">Analytics</a><a href="#work">Work queue</a><a href="#page">Page checks</a></nav></div><div class="intro"><h1>${esc(new URL(site.page).hostname)}</h1><p>${esc(site.goal)}</p></div></div></header>
  <main class="wrap body"><section class="focus"><span class="label">${ready?.status === "needs approval" && !failedPage ? "Your approval is needed" : "Next action"}</span><h2>${esc(focus)}</h2><a href="${focusLink}">${focusLink === "#work" ? "Review the evidence" : "View page check"} →</a></section>
  <section class="panel" id="analytics"><div class="head"><div><h2>Search performance</h2><p class="sub">${period}</p></div><div class="controls">${buttons}</div></div><div id="feedback" role="status" aria-live="polite"></div>
  ${mode === "snapshot" ? `<details><summary>How to refresh this snapshot</summary><p>Open the live dashboard on this computer to update analytics. If it is closed, ask your agent to start it with the project’s Google connection.</p></details>` : ""}
  <div class="sources"><article class="source"><div class="sourcehead"><h3>Google Search Console</h3><span class="scope">Priority page</span></div><div class="metrics">${metric("Search impressions",gsc?.impressions)}${metric("Search clicks",gsc?.clicks)}</div><p class="note">${sourceNote(gsc,"How often this page appeared in Google Search and how often someone clicked.")}</p></article>
  <article class="source analytics"><div class="sourcehead"><h3>Google Analytics</h3><span class="scope">Whole site</span></div><div class="metrics">${metric("Organic search sessions",ga4?.organicSessions)}</div><p class="note">${sourceNote(ga4,"Visits that began with an unpaid search result.")}</p></article></div>
  <details><summary>Report details</summary><p>Search Console property · ${esc(gsc?.property ?? "Awaiting report")}</p><p>GA4 property · ${esc(ga4?.property ?? "Awaiting report")}</p>${savedAt ? `<p>Report saved locally · ${time(savedAt)}</p>` : ""}</details>
  ${current?.googleError ? `<p class="tip">Last scheduled or page refresh reported a Google error · ${esc(current.googleError)}</p>` : ""}</section>
  <div class="pair"><section class="panel" id="work"><div class="head"><div><h2>Work queue</h2><p class="sub">${jobs.filter(j=>j.status==="open").length} open · ${jobs.filter(j=>j.status==="needs approval").length} awaiting approval · ${jobs.filter(j=>j.status==="done").length} done</p></div>
  <select aria-label="Filter work by status" id="filter"><option value="all">All work</option><option value="open">Open</option><option value="needs approval">Needs approval</option><option value="done">Done</option></select></div>${entries}<p class="empty note" id="empty" ${jobs.length ? "hidden" : ""}>${jobs.length ? "No work matches this filter." : "Your agent can record its first finding and follow-up here."}</p></section>
  <div class="side"><section class="panel" id="page"><h2>Priority page</h2><p><a class="url" href="${esc(site.page)}">${esc(site.page)}</a></p><p><b>${current ? pageStatus + (current.status == null ? "" : " · HTTP " + esc(current.status)) : "Awaiting the first check"}</b></p>${current ? `<p class="note">Checked ${time(current.at)}</p><p>${esc(current.next)}</p><details><summary>Recent page checks (${checks.length})</summary><ul>${checks.map(c=>`<li>${time(c.at)}${esc(c.observed)}</li>`).join("")}</ul></details>` : ""}</section>
  <section class="panel"><h2>Next scheduled check</h2>${schedule ? `<p><strong>${time(schedule.nextRun)}</strong></p><p class="note">${esc(schedule.scope)}</p><details><summary>Schedule details</summary><p>${esc(schedule.name)}</p><p>Last verified ${time(schedule.verifiedAt)}</p></details>` : "<p>On demand. No schedule has been verified.</p>"}</section></div></div>
  <footer>SEO Tools for Agents · Local workspace</footer></main><script>${client}</script></body></html>`;
}

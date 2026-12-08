import { randomUUID } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, writeFileSync } from "node:fs";
import { resolve, join } from "node:path";
import { googleReport } from "./google.mjs";
import { execFileSync } from "node:child_process";

const [action, directory, ...args] = process.argv.slice(2);
const root = resolve(directory || ".");
const path = (name) => join(root, name);
const read = (name) => JSON.parse(readFileSync(path(name), "utf8"));
const now = () => new Date().toISOString();

function write(name, contents) {
  const tmp = path(name + "." + randomUUID() + ".tmp");
  writeFileSync(tmp, contents, { mode: 0o600 });
  renameSync(tmp, path(name));
}
const json = (value) => JSON.stringify(value, null, 2) + "\n";
const escape = (value) => String(value).replace(/[&<>"']/g, (c) => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
})[c]);

function pageUrl(value) {
  const url = new URL(value);
  if (!["https:", "http:"].includes(url.protocol) || url.username || url.password)
    throw Error("Use a public HTTP or HTTPS page URL without credentials.");
  url.hash = "";
  return url.href;
}

function init() {
  const [page, goal] = args;
  const url = pageUrl(page);
  if (!goal?.trim()) throw Error("Give the project a business goal.");
  mkdirSync(root, { recursive: true });
  if (existsSync(path("site.json"))) {
    if (read("site.json").page !== url) throw Error("This folder already belongs to a different priority page.");
    return;
  }
  if (readdirSync(root).length) throw Error("Choose an empty site workspace folder inside your project.");
  write(".gitignore", "*\n");
  write("site.json", json({ page: url, goal, ga4Property: null, searchConsoleProperty: null, googleAuth: "agent-import" }));
  write("work.json", json([]));
}

async function pageCheck(page) {
  const response = await fetch(page, { signal: AbortSignal.timeout(25000), headers: { "user-agent": "STFA-Local-Workspace/1.0" } });
  await response.body?.cancel();
  const robots = response.headers.get("x-robots-tag");
  const observed = "HTTP " + response.status + " at " + response.url + (robots ? ". X-Robots-Tag: " + robots : "");
  let next = "Check the exact page in Google URL Inspection and compare it with its intended search queries.";
  if (!response.ok) next = "Investigate the HTTP response and retest this URL.";
  else if (response.redirected) next = "Confirm that this redirect reaches the intended page.";
  else if (robots && /\b(noindex|none)\b/i.test(robots)) next = "Review the HTTP indexing directive and confirm which crawlers it applies to.";
  return { at: now(), status: response.status, observed, next };
}

function validateEvidence(data, site) {
  if (data.page !== site.page) throw Error("The evidence belongs to a different priority page.");
  for (const field of ["from", "through"]) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(data[field]) || new Date(data[field]).toISOString().slice(0, 10) !== data[field]) throw Error("Use valid ISO reporting dates.");
  }
  if (data.from > data.through || data.through > now().slice(0,10)) throw Error("Invalid reporting window.");
  if (!data.gsc && !data.ga4) throw Error("Include at least one verified Google source.");
  if (data.gsc) {
    const prop = site.searchConsoleProperty;
    const url = new URL(site.page);
    const domain = prop?.startsWith("sc-domain:") && prop.slice(10);
    const matches = domain ? url.hostname === domain || url.hostname.endsWith("." + domain) : prop && site.page.startsWith(prop) && new URL(prop).origin === url.origin;
    if (!matches || data.gsc.property !== prop) throw Error("Confirm the matching Search Console property in site.json.");
    for (const key of ["clicks","impressions"]) if (!validCount(data.gsc, key)) throw Error("Expected a nonnegative Search Console count.");
  }
  if (data.ga4 && (!/^\d+$/.test(String(site.ga4Property)) || String(data.ga4.property) !== String(site.ga4Property) || !validCount(data.ga4, "organicSessions"))) throw Error("Check the GA4 property and organic session count.");
}

function validCount(source, key) {
  return source.status === "no rows" ? source[key] === undefined : Number.isSafeInteger(source[key]) && source[key] >= 0;
}

function sourceLabel(source, fallback) {
  return source ? source.property + (source.status === "no rows" ? " · verified, no rows for this window" : "") : fallback;
}

async function refresh(site) {
  let check;
  try { check = await pageCheck(site.page); }
  catch (error) { check = { at: now(), status: null, observed: "Page request failed: " + error.message, next: "Check network access and retry the public page." }; }
  const problems = [];
  if (site.googleAuth === "application-default") {
    try {
      const {report, failures} = await googleReport(site);
      problems.push(...failures);
      if (report.gsc || report.ga4) {
        validateEvidence(report, site);
        write("evidence.json", json(report));
      } else if (!failures.length) problems.push("Configure at least one Google property.");
    } catch (error) { problems.push(error.message); }
  }
  if (problems.length) check.googleError = problems.join(" ");
  mkdirSync(path("checks"), { recursive: true });
  write(join("checks", check.at.replaceAll(":", "-") + "-" + randomUUID() + ".json"), json(check));
  render(site);
  if (check.status === null) throw Error(check.observed);
  if (problems.length) throw Error(check.googleError);
}

function render(site) {
  const files = existsSync(path("checks")) ? readdirSync(path("checks")).filter(n => n.endsWith(".json")).sort().reverse() : [];
  const checks = files.slice(0, 8).map(n => read(join("checks", n)));
  const current = checks[0];
  const evidence = existsSync(path("evidence.json")) ? read("evidence.json") : null;
  if (evidence) validateEvidence(evidence, site);
  const jobs = read("work.json");
  if (!Array.isArray(jobs) || jobs.some(job => !job || !["open","needs approval","done"].includes(job.status) || !job.action || !job.evidence)) throw Error("Each work.json entry needs status, action and evidence. See the workspace guide.");
  const schedule = existsSync(path("schedule.json")) ? read("schedule.json") : null;
  const section = (heading, content) => '<section><h2>' + heading + '</h2>' + content + '</section>';
  const p = (value) => '<p>' + escape(value) + '</p>';
  const metric = (label,value) => '<div class="metric"><span>' + label + '</span><strong>' + escape(value ?? "—") + '</strong></div>';
  const dateRange = evidence ? evidence.from + " to " + evidence.through : "Waiting for a verified Google report";
  const body = [
    '<header><small>SEO Tools for Agents</small><h1>' + escape(new URL(site.page).hostname) + '</h1>' + p(site.goal) + '</header>',
    section("Search performance", p(dateRange) + '<div class="metrics">' + metric("Page clicks",evidence?.gsc?.clicks) + metric("Page impressions",evidence?.gsc?.impressions) + metric("Site organic sessions",evidence?.ga4?.organicSessions) + '</div>' +
      p("Search Console · " + sourceLabel(evidence?.gsc, "Awaiting a verified page report")) + p("Analytics · " + sourceLabel(evidence?.ga4, "Awaiting a verified property report")) +
      (current?.googleError ? p("Google refresh needs attention · " + current.googleError) : "")),
    section("Priority page",p(site.page) + p(current?.observed ?? "Awaiting the first page check") + (current ? p("Checked " + current.at + " · " + current.next) : "")),
    section("Work and decisions", jobs.length ? '<ul>' + jobs.map(j=>'<li><strong>' + escape(j.status) + ' · ' + escape(j.action) + '</strong>' + p(j.evidence) + (j.recheck ? p("Recheck: " + j.recheck) : "") + '</li>').join("") + '</ul>' : p("Choose the first action from the page check and available search evidence.")),
    section("Refresh schedule", schedule ? p(schedule.name + " · as verified " + schedule.verifiedAt + " · next run " + schedule.nextRun) + p(schedule.scope) : p("On demand. No schedule has been verified.")),
    section("Recent page checks", checks.length ? '<ul>' + checks.map(c => '<li><time>' + escape(c.at) + '</time> ' + escape(c.observed) + '</li>').join("") + '</ul>' : p("No page checks recorded yet."))
  ].join("");
  write("dashboard.html", '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>SEO workspace · ' + escape(new URL(site.page).hostname) + '</title><style>*{box-sizing:border-box}body{margin:0;background:#edf3f8;color:#102f48;font:16px/1.55 system-ui,sans-serif}main{max-width:850px;margin:auto;padding:28px 16px}header,section{padding:clamp(18px,4vw,32px);border-radius:12px;margin-bottom:14px}header{background:#123853;color:white}small,time,span{font-size:.85rem}h1,h2,p{margin:.35em 0;overflow-wrap:anywhere}h2{font-size:1.18rem}section{background:white;border:1px solid #cfdee8}.metrics{display:grid;grid-template-columns:repeat(auto-fit,minmax(145px,1fr));gap:10px;margin:16px 0}.metric{padding:12px;background:#edf5fa;border-radius:8px}.metric strong{display:block;font-size:1.8rem}li{margin:.6rem 0;overflow-wrap:anywhere}time{display:block;color:#405e73}</style><main>' + body + '</main></html>');
}

try {
  if (!directory) throw Error("Usage: node workspace.mjs init FOLDER URL GOAL | refresh FOLDER | import FOLDER REPORT.json | render FOLDER");
  if (action === "init") init();
  const site = read("site.json");
  pageUrl(site.page);
  if (action === "scheduled") {
    const name = args[0];
    if (process.platform !== "win32" || !/^STFA-local-[A-F0-9]{20}$/.test(name)) throw Error("Expected a registered Windows workspace task.");
    const query = "$ErrorActionPreference='Stop'; (Get-ScheduledTaskInfo -TaskName $env:STFA_REFRESH_TASK).NextRunTime.ToUniversalTime().ToString('o')";
    const shell = join(process.env.SystemRoot, "System32", "WindowsPowerShell", "v1.0", "powershell.exe");
    const nextRun = execFileSync(shell, ["-NoProfile","-NonInteractive","-Command",query], { encoding:"utf8", windowsHide:true, timeout:30000, env:{...process.env,STFA_REFRESH_TASK:name} }).trim();
    if (!(Date.parse(nextRun) > Date.now())) throw Error("Windows did not confirm a future run.");
    const scope = site.googleAuth === "application-default" ? "Public page and configured Google properties." : "Public page only. Google figures retain their last imported reporting dates.";
    write("schedule.json",json({name,verifiedAt:now(),nextRun,scope}));
    await refresh(site);
  }
  else if (action === "refresh") await refresh(site);
  else if (action === "import") {
    const evidence = JSON.parse(readFileSync(resolve(args[0]), "utf8"));
    validateEvidence(evidence, site);
    write("evidence.json", json(evidence));
    render(site);
  } else if (["render","init"].includes(action)) render(site);
  else throw Error("Unknown workspace command: " + action);
  console.log(path("dashboard.html"));
} catch (error) { console.error(error.message); process.exitCode = 1; }

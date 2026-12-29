import { googleConnection, workspaceToken } from "./google-access.mjs";
import { mcpReport } from "./google-client.mjs";
import { randomUUID } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, writeFileSync } from "node:fs";
import { resolve, join } from "node:path";
import { dashboard } from "./dashboard.mjs";
import { planTask, stages, starterPlan, recordOutcome } from "./work-queue.mjs";
import { dashboardAddress, serveDashboard } from "./dashboard-server.mjs";
import { googleReport } from "./google.mjs";
import { belongs, checkTracking, emptyTracking, updateTracking, mergeEdits, validateBreakdowns } from "./tracking.mjs";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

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

function validateProvider(report) {
  const text = v => typeof v === "string" && v.trim().length > 0;
  if (!report || (report.note != null && typeof report.note !== "string") || ![report.title,report.source,report.period].every(text) ||
      !Array.isArray(report.columns) || !report.columns.length || !report.columns.every(text) ||
      !Array.isArray(report.rows) || report.rows.some(row => !Array.isArray(row) ||
        row.length !== report.columns.length || row.some(v => v !== null && typeof v !== "string" && !Number.isFinite(v))))
    throw Error("Check the provider report title, source, period, columns and rows.");
}

function validateEvidence(data, site) {
  if (data.page !== site.page) throw Error("The evidence belongs to a different priority page.");
  for (const field of ["from", "through"]) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(data[field]) || new Date(data[field]).toISOString().slice(0, 10) !== data[field]) throw Error("Use valid ISO reporting dates.");
  }
  if (data.from > data.through || data.through > now().slice(0,10)) throw Error("Invalid reporting window.");
  if (!data.gsc && !data.ga4) throw Error("Include at least one verified Google source.");
  if (data.gsc) {
    validateBreakdowns(data.gsc,site);
    const prop = site.searchConsoleProperty;
    const url = new URL(site.page);
    const domain = prop?.startsWith("sc-domain:") && prop.slice(10);
    const matches = domain ? url.hostname === domain || url.hostname.endsWith("." + domain) : prop && site.page.startsWith(prop) && new URL(prop).origin === url.origin;
    if (!matches || data.gsc.property !== prop) throw Error("Confirm the matching Search Console property in site.json.");
    for (const key of ["clicks","impressions"]) if (!validCount(data.gsc, key)) throw Error("Expected a nonnegative Search Console count.");
  }
  if (data.ga4 && (!/^\d+$/.test(String(site.ga4Property)) || String(data.ga4.property) !== String(site.ga4Property) || !validCount(data.ga4, "organicSessions"))) throw Error("Check the GA4 property and organic session count.");
  if (data.gsc?.position !== undefined && (!Number.isFinite(data.gsc.position) || data.gsc.position < 0)) throw Error("Check the average search position.");
  if (data.gsc?.site !== undefined) {
    const all = data.gsc.site;
    if (!all || !["clicks","impressions"].every(k=>Number.isSafeInteger(all[k]) && all[k]>=0))
      throw Error("Check site-wide counts.");
  }
  if (data.gsc?.discovery !== undefined) validateBreakdowns({queries:data.gsc.discovery},site);
  const conversions = data.ga4?.organicKeyEvents;
  if (conversions !== undefined && (!Number.isFinite(conversions) || conversions<0 || data.ga4.organicSessions == null))
    throw Error("Check organic key events.");
  for (const scope of [data.gsc,data.gsc?.site]) {
  const days = scope?.daily;
  if (days !== undefined) {
    if (!Array.isArray(days) || days.length > 366 || days.some((d,i) =>
      !d || typeof d.date !== "string" || d.date < data.from || d.date > data.through ||
      !/^\d{4}-\d{2}-\d{2}$/.test(d.date) || new Date(d.date).toISOString().slice(0,10) !== d.date ||
      (i && d.date <= days[i-1].date) || !Number.isSafeInteger(d.clicks) || d.clicks < 0 ||
      !Number.isSafeInteger(d.impressions) || d.impressions < 0
    )) throw Error("Use unique, ascending Search Console dates within this report and nonnegative daily counts.");
    for (const key of ["clicks","impressions"]) {
      if (days.reduce((total,d) => total + d[key],0) !== scope[key]) throw Error("Daily " + key + " must match the page total.");
    }
  }
  }
  const events = data.ga4?.events;
  if (events !== undefined && (!Array.isArray(events) || events.length > 100 || events.some(e => typeof e?.name !== "string" || !e.name.trim() || !Number.isSafeInteger(e.count) || e.count < 0))) throw Error("Check the GA4 event names and counts.");
  for (const count of [data.ga4?.totalSessions, data.ga4?.engagedSessions]) {
    if (count !== undefined && (!Number.isSafeInteger(count) || count < 0)) throw Error("Check the site-wide session counts.");
  }
}

function validCount(source, key) {
  return source.status === "no rows" ? source[key] === undefined : Number.isSafeInteger(source[key]) && source[key] >= 0;
}

function trackingFor(site) {
  return existsSync(path("tracking.json")) ? checkTracking(read("tracking.json"),site) : emptyTracking();
}

function editResults(site) {
  if (!existsSync(path("edit-results.json"))) return [];
  const data = read("edit-results.json");
  if (data.property !== site.searchConsoleProperty) return [];
  validateBreakdowns(data,site);
  return data.edits;
}

function readGoogle(site,accessToken) {
  if (site.googleAuth==="google-mcp" && !accessToken) return mcpReport(root);
  const includeEvents = read("work.json").some(job => job.check === "ga4-events" && job.status !== "done");
  return googleReport(site, {accessToken,includeEvents,tracking:trackingFor(site),savedEdits:editResults(site)});
}

async function refresh(site) {
  let check;
  try { check = await pageCheck(site.page); }
  catch (error) { check = { at: now(), status: null, observed: "Page request failed: " + error.message, next: "Check network access and retry the public page." }; }
  const problems = [];
  if (["application-default","google-mcp"].includes(site.googleAuth)) {
    try {
      const {report, previous, failures} = await readGoogle(site);
      problems.push(...failures);
      if ((report.gsc || report.ga4) && !(site.googleAuth==="google-mcp" && failures.length)) {
        storeReport(report, site, previous);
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

function historyPath(from, through) {
  return join("reports", from + "_" + through + ".json");
}

function comparison(report, site) {
  if (!report) return null;
  const start = Date.parse(report.from);
  const end = Date.parse(report.through);
  const through = new Date(start - 86400000).toISOString().slice(0,10);
  const from = new Date(start - 86400000 - (end-start)).toISOString().slice(0,10);
  const name = historyPath(from, through);
  if (!existsSync(path(name))) return null;
  try {
    const prior = read(name);
    if (prior.from !== from || prior.through !== through) return null;
    validateEvidence(prior, site);
    return prior;
  } catch {
    // A stale property or damaged archive must never block the current report.
    return null;
  }
}

function storeReport(report, site, previous) {
  validateEvidence(report, site);
  if (previous) validateEvidence(previous, site);
  mkdirSync(path("reports"), {recursive:true});
  function archive(data) {
    write(historyPath(data.from, data.through), json(data));
  }
  if (existsSync(path("evidence.json"))) {
    const current = read("evidence.json");
    let valid = true;
    try { validateEvidence(current, site); } catch { valid = false; }
    if (valid) archive(current);
  }
  if (previous) archive({...comparison(report,site),...previous});
  if (report.gsc?.edits?.length) {
    const edits = mergeEdits(editResults(site),report.gsc.edits,trackingFor(site));
    write("edit-results.json",json({property:site.searchConsoleProperty,edits}));
  }
  archive(report);
  write("evidence.json", json(report));
}

function dashboardHtml(site, mode = "snapshot", provider = false) {
  const files = existsSync(path("checks")) ? readdirSync(path("checks")).filter(n => n.endsWith(".json")).sort().reverse() : [];
  const checks = files.slice(0, 8).map(n => read(join("checks", n)));
  const evidence = existsSync(path("evidence.json")) ? read("evidence.json") : null;
  if (evidence) validateEvidence(evidence, site);
  const jobs = read("work.json");
  if (!Array.isArray(jobs) || jobs.some(job => !job || !stages.includes(job.status) || !job.action || !job.evidence)) throw Error("Each work.json entry needs status, action and evidence. See the workspace guide.");
  const schedule = existsSync(path("schedule.json")) ? read("schedule.json") : null;
  let custom = [];
  if (existsSync(path("custom-reports.json"))) {
    try { custom = read("custom-reports.json"); }
    catch { custom = null; }
  }
  return dashboard({site, mode, provider, jobs, evidence, previous:comparison(evidence,site), custom, checks, schedule,
    tracking:trackingFor(site), savedEdits:editResults(site), address:dashboardAddress(root),
    monitoring:existsSync(path("monitoring.json")) ? read("monitoring.json") : null});
}
function render(site) {
  write("dashboard.html", dashboardHtml(site));
}
function saveReport(report, site, previous) {
  storeReport(report, site, previous);
  render(site);
}

try {
  if (!directory) throw Error("Usage: node workspace.mjs init FOLDER URL GOAL | refresh FOLDER | import FOLDER REPORT.json | render FOLDER");
  if (action === "init" || action === "setup") {
    const fresh = !existsSync(path("site.json"));
    init();
    if (fresh && action === "setup") {
      write("work.json",json(starterPlan(read("site.json"))));
      write("tracking.json",json({...emptyTracking(),sitewide:true}));
    }
  }
  const site = read("site.json");
  pageUrl(site.page);
  if (action === "scheduled") {
    const name = args[0];
    if (process.platform !== "win32" || !/^STFA-local-[A-F0-9]{20}$/.test(name)) throw Error("Expected a registered Windows workspace task.");
    const query = "$ErrorActionPreference='Stop'; (Get-ScheduledTaskInfo -TaskName $env:STFA_REFRESH_TASK).NextRunTime.ToUniversalTime().ToString('o')";
    const shell = join(process.env.SystemRoot, "System32", "WindowsPowerShell", "v1.0", "powershell.exe");
    const nextRun = execFileSync(shell, ["-NoProfile","-NonInteractive","-Command",query], { encoding:"utf8", windowsHide:true, timeout:30000, env:{...process.env,STFA_REFRESH_TASK:name} }).trim();
    if (!(Date.parse(nextRun) > Date.now())) throw Error("Windows did not confirm a future run.");
    const scope = ["application-default","google-mcp"].includes(site.googleAuth) ? "Public page and configured Google properties." : "Public page only. Google figures retain their last imported reporting dates.";
    write("schedule.json",json({name,verifiedAt:now(),nextRun,scope}));
    await refresh(site);
  }
  else if (action === "serve" || action === "setup") {
    if (action === "setup") render(site);
    const google=googleConnection(root,new URL(dashboardAddress(root)).origin);
    await serveDashboard(root, action === "setup" ? [] : args, {
      google,
      site:()=>read("site.json"),
      mode: () => ["application-default","google-mcp"].includes(read("site.json").googleAuth) ? "google" : "import",
      connect: async (next,grant,store)=>{
        const prior=read("site.json");
        if (existsSync(path("evidence.json"))) {
          try { validateEvidence(read("evidence.json"),next); }
          catch { throw Error("Saved reports use different properties. Use the same properties or create a separate client folder."); }
        }
        const token=await workspaceToken(next,{get:()=>grant});
        const {report,previous,failures}=await readGoogle(next,token);
        if (failures.length || !report.gsc || !report.ga4)
          throw Error(failures.join(" ") || "Could not verify both properties.");
        validateEvidence(report,next);
        if (previous) validateEvidence(previous,next);
        if (json(read("site.json"))!==json(prior)) throw Error("Settings changed. Reload before connecting.");
        let old=null;
        // A fresh, verified grant can replace an unreadable or legacy grant.
        if (store.exists()) { try { old=store.get(); } catch {} }
        store.put(grant);
        try {
          write("site.json",json(next));
          saveReport(report,next,previous);
        } catch(error) {
          if (old) store.put(old); else store.remove();
          write("site.json",json(prior));
          throw error;
        }
      },
      period: days=>{
        const selected=read("site.json");
        if (selected.googleAuth!=="google-mcp" || ![7,28,90].includes(days)) throw Error("Choose a valid reporting period.");
        const next={...selected,reportDays:days};
        write("site.json",json(next));
        render(next);
      },
      disconnect: async (revoke=false)=>{
        const selected=read("site.json");
        if (selected.googleAuth!=="google-mcp") throw Error("No Google MCP connection.");
        await google.disconnect(revoke);
        const next={...selected,googleAuth:"agent-import"};
        write("site.json",json(next));
        render(next);
      },
      html: (mode, provider) => dashboardHtml(read("site.json"), mode, provider),
      save: report => saveReport(report, read("site.json")),
      tracking: input => {
        const selected = read("site.json");
        const state = updateTracking(trackingFor(selected),selected,input);
        write("tracking.json",json(state));
        render(selected);
      },
      plan: input => {
        write("work.json", json(planTask(read("work.json"),input,now())));
        render(read("site.json"));
      },
      inspect: async () => {
        const selected = read("site.json");
        const check = await pageCheck(selected.page);
        mkdirSync(path("checks"), { recursive:true });
        write(join("checks", check.at.replaceAll(":", "-") + "-" + randomUUID() + ".json"), json(check));
        render(selected);
      },
      provider: input => {
        const selected = read("site.json");
        const updates = Array.isArray(input) ? input : [input];
        if (!updates.length) throw Error("No provider reports received.");
        let reports = existsSync(path("custom-reports.json")) ? read("custom-reports.json") : [];
        reports.forEach(validateProvider);
        for (const report of updates) {
          if (report?.page !== selected.page) throw Error("This report belongs to another project.");
          validateProvider(report);
          const {title,source,period,columns,rows,note} = report;
          reports = reports.filter(r=>r.source!==source || r.title!==title || r.period!==period);
          reports.unshift({title,source,period,columns,rows,note});
        }
        write("custom-reports.json",json(reports));
        render(selected);
      },
      sources: async ({searchConsoleProperty,ga4Property,reportDays,googleAuth}) => {
        const selected = read("site.json");
        if (selected.googleAuth==="google-mcp") throw Error("Disconnect Google before switching connection methods.");
        if (![7,28,90].includes(reportDays) || !["agent-import","application-default"].includes(googleAuth))
          throw Error("Choose a reporting period and connection method.");
        const next = {...selected,reportDays,googleAuth,searchConsoleProperty:searchConsoleProperty.trim() || null,
          ga4Property:ga4Property.trim() || null};
        if (next.ga4Property && !/^\d+$/.test(next.ga4Property)) throw Error("Use a numeric GA4 property ID.");
        if (next.searchConsoleProperty && !belongs(next.page,next)) throw Error("Choose the matching Search Console property.");
        if (existsSync(path("evidence.json"))) validateEvidence(read("evidence.json"),next);
        trackingFor(next);
        write("site.json",json(next));
        render(next);
      },
      outcome: input => {
        const jobs = recordOutcome(read("work.json"), input, now());
        write("work.json", json(jobs));
        render(read("site.json"));
      },
      schedule: ({day, at}) => {
        if (process.platform !== "win32" || !existsSync(path("schedule.json"))) throw Error("No editable Windows schedule is available.");
        const days = ["Sunday","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"];
        if (!days.includes(day) || typeof at !== "string" || !/^([01]\d|2[0-3]):[0-5]\d$/.test(at)) throw Error("Choose a weekday and a valid local time.");
        const script = fileURLToPath(new URL("./schedule.ps1", import.meta.url));
        const shell = join(process.env.SystemRoot,"System32","WindowsPowerShell","v1.0","powershell.exe");
        try {
          execFileSync(shell, ["-NoProfile","-NonInteractive","-ExecutionPolicy","Bypass","-File",script,"-Mode","Reschedule","-Workspace",root,"-Day",day,"-At",at,"-Node",process.execPath], {windowsHide:true,timeout:30000,stdio:"pipe"});
        } catch { throw Error("Windows could not confirm the change. Check that the weekly task is enabled and try again."); }
        render(read("site.json"));
      },
      refresh: async () => {
        const selected = read("site.json");
        const {report, previous, failures} = await readGoogle(selected);
        if (failures.length) throw Error(failures.join(" "));
        saveReport(report, read("site.json"), previous);
      },
    });
  } else if (action === "address") console.log(dashboardAddress(root));
  else if (action === "refresh") await refresh(site);
  else if (action === "import") {
    const evidence = JSON.parse(readFileSync(resolve(args[0]), "utf8"));
    saveReport(evidence, site);
  } else if (["render","init"].includes(action)) render(site);
  else throw Error("Unknown workspace command: " + action);
  if (!["serve","address"].includes(action)) console.log(path("dashboard.html"));
} catch (error) { console.error(error.message); process.exitCode = 1; }

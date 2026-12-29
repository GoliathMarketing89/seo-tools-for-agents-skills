import { readFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { join } from "node:path";
import { homedir } from "node:os";
import { emptyTracking, windows } from "./tracking.mjs";

// Older dashboards use a 300-character query label as their comparison key.
// Preserve the source text and distinguish queries with identical prefixes.
function discoveryQuery(query) {
  if (query.length <= 300) return {query};
  const suffix=createHash("sha256").update(query).digest("hex").slice(0,16);
  return {query:query.slice(0,278).toWellFormed()+"… ["+suffix+"]",fullQuery:query};
}

export async function request(url, body, token) {
  const response = await fetch(url, {
    method: body === undefined ? "GET" : "POST", redirect:"error", signal: AbortSignal.timeout(30000),
    headers: token ? { authorization: "Bearer " + token, "content-type": "application/json" } : undefined,
    body: token ? JSON.stringify(body) : body,
  });
  if (!response.ok) throw Error(new URL(url).hostname + " returned HTTP " + response.status + ". Check read access and the selected property.");
  return response.json();
}

async function adcToken() {
  const gcloud = process.env.CLOUDSDK_CONFIG || (process.platform === "win32"
    ? join(process.env.APPDATA, "gcloud") : join(homedir(), ".config", "gcloud"));
  const credentials = JSON.parse(await readFile(process.env.GOOGLE_APPLICATION_CREDENTIALS || join(gcloud, "application_default_credentials.json"), "utf8"));
  if (credentials.type !== "authorized_user" || !credentials.refresh_token || !credentials.client_id || !credentials.client_secret)
    throw Error("Use an authorized-user Google ADC file or import evidence from the agent.");
  const { access_token: token } = await request("https://oauth2.googleapis.com/token", new URLSearchParams({
    grant_type: "refresh_token", client_id: credentials.client_id, client_secret: credentials.client_secret, refresh_token: credentials.refresh_token,
  }));
  if (!token) throw Error("Google did not return an access token.");
  return token;
}

export async function googleReport(site, {includeEvents = false, tracking = emptyTracking(), savedEdits = [], accessToken} = {}) {
  if (site.googleAuth === "google-mcp" && !accessToken) throw Error("Reconnect Google in Connections.");
  const token = accessToken || await adcToken();
  const day = 86400000;
  const now = Date.now();
  const date = offset => new Date(now - offset * day).toISOString().slice(0,10);
  const days = [7,28,90].includes(site.reportDays) ? site.reportDays : 28;
  const report = { page: site.page, from: date(days+3), through: date(4) };
  const prior = { page: site.page, from: date(2*days+3), through: date(days+4) };
  const failures = [];
  const extra = [];
  if (site.searchConsoleProperty) {
    try {
      const exactPage = expression => ({dimension:"page",operator:"equals",expression});
      const search = (period, dimensions, filter = exactPage(site.page)) => request("https://www.googleapis.com/webmasters/v3/sites/" + encodeURIComponent(site.searchConsoleProperty) + "/searchAnalytics/query", {
        startDate: period.from, endDate: period.through, type: "web", dataState: "final", dimensions,
        ...(filter ? {dimensionFilterGroups:[{filters:[filter]}]} : {}),
        ...(dimensions?.[0] === "page" ? {rowLimit:25000} : {}),
      }, token);
      const totals = async period => {
        const row = (await search(period)).rows?.[0];
        period.gsc = row ? { property: site.searchConsoleProperty, clicks: row.clicks, impressions: row.impressions, position: row.position } : { property: site.searchConsoleProperty, status: "no rows" };
      };
      await totals(report);
      const measurements = ({clicks,impressions,position}) => ({clicks,impressions,position});
      async function breakdown(period) {
        const tasks = [];
        if (tracking.sitewide) {
          tasks.push(async () => {
            const {rows=[]} = await search(period,["date"],null);
            if (!rows.length) return;
            const daily = rows.map(({keys,clicks,impressions})=>({date:keys[0],clicks,impressions})).sort((a,b)=>a.date.localeCompare(b.date));
            const sum = field => daily.reduce((total,row)=>total+row[field],0);
            period.gsc.site = {daily, clicks:sum("clicks"), impressions:sum("impressions")};
          });
          tasks.push(async () => {
            const {rows=[]} = await search(period,["query"],null);
            period.gsc.discovery = rows.map(r=>({...discoveryQuery(r.keys[0]),...measurements(r)}));
          });
        }
        if (tracking.keywords.length) tasks.push(async () => {
          const terms = tracking.keywords.map(q=>q.replace(/[.*+?^${}()|[\]\\]/g,"\\$&"));
          const filter = {dimension:"query",operator:"includingRegex",expression:"(?i)^(" + terms.join("|") + ")$"};
          const {rows=[]} = await search(period,["query"],filter);
          period.gsc.queries = rows.map(r=>({query:r.keys[0],...measurements(r)}));
        });
        if (tracking.sitewide) tasks.push(async () => {
          const {rows=[]} = await search(period,["page"],null);
          period.gsc.pages = rows.map(r=>({page:r.keys[0],...measurements(r)}));
        });
        await Promise.allSettled(tasks.map(run=>run()));
      }
      extra.push(() => breakdown(report), async () => { await totals(prior); await breakdown(prior); });
      const ready = tracking.changes.filter(c=>windows(c.date).after.through<=report.through &&
        !savedEdits.some(e=>e.date===c.date && e.page===c.page));
      // Rotate the batch so an edit without data cannot indefinitely block older changes.
      const offset = ready.length>5 ? Math.floor(now/day)*5 % ready.length : 0;
      const batch = ready.slice(offset).concat(ready.slice(0,offset)).slice(0,5);
      for (const {date,page} of batch) extra.push(async () => {
        const {before,after} = windows(date);
        const read = async period => (await search(period,undefined,exactPage(page))).rows?.[0];
        const [a,b] = await Promise.all([read(before),read(after)]);
        if (a && b) (report.gsc.edits ??= []).push({page,date,
          before:{...before,...measurements(a)}, after:{...after,...measurements(b)}});
      });
      if (report.gsc.impressions) extra.push(async () => {
        const {rows} = await search(report, ["date"]);
        const daily = rows?.map(({keys,clicks,impressions}) => ({date:keys[0],clicks,impressions})).sort((a,b)=>a.date.localeCompare(b.date));
        if (daily?.length && ["clicks","impressions"].every(key =>
          daily.reduce((sum,d)=>sum+d[key],0) === report.gsc[key])) report.gsc.daily = daily;
      });
    } catch (error) { failures.push(error.message); }
  }
  if (site.ga4Property) {
    try {
      if (!/^\d+$/.test(String(site.ga4Property))) throw Error("Use the numeric GA4 property ID.");
      const organic = period => request("https://analyticsdata.googleapis.com/v1beta/properties/" + site.ga4Property + ":runReport", {
        dateRanges: [{ startDate: period.from, endDate: period.through }], metrics: [{ name: "sessions" }, { name: "keyEvents" }],
        dimensionFilter: { filter: { fieldName: "sessionDefaultChannelGroup", stringFilter: { matchType: "EXACT", value: "Organic Search" } } },
      }, token);
      const traffic = async period => {
        const row = (await organic(period)).rows?.[0];
        period.ga4 = row ? { property: site.ga4Property, organicSessions: Number(row.metricValues[0].value) } : { property: site.ga4Property, status: "no rows" };
        if (row?.metricValues[1]?.value != null) period.ga4.organicKeyEvents = Number(row.metricValues[1].value);
        const totals = await request("https://analyticsdata.googleapis.com/v1beta/properties/" + site.ga4Property + ":runReport", {
          dateRanges: [{ startDate: period.from, endDate: period.through }],
          metrics: [{ name: "sessions" }, { name: "engagedSessions" }],
        }, token);
        if (totals.rows?.length) {
          const [sessions, engaged] = totals.rows[0].metricValues;
          period.ga4.totalSessions = Number(sessions.value);
          period.ga4.engagedSessions = Number(engaged.value);
        } else period.ga4.totalStatus = "no rows";
      };
      await traffic(report);
      extra.push(() => traffic(prior));
      if (includeEvents) {
        const events = await request("https://analyticsdata.googleapis.com/v1beta/properties/" + site.ga4Property + ":runReport", {
          dateRanges: [{startDate:report.from, endDate:report.through}],
          dimensions:[{name:"eventName"}], metrics:[{name:"eventCount"}],
          orderBys:[{metric:{metricName:"eventCount"},desc:true}], limit:"100",
        }, token);
        report.ga4.events = (events.rows || []).map(row => ({
          name:row.dimensionValues[0].value, count:Number(row.metricValues[0].value),
        }));
      }
    } catch (error) { failures.push(error.message); }
  }
  // Optional details must not prevent a refresh when the main report succeeded.
  await Promise.allSettled(extra.map(read => read()));
  return {report, previous:prior.gsc || prior.ga4 ? prior : undefined, failures};
}

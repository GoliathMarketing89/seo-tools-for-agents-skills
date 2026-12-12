import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { homedir } from "node:os";

async function request(url, body, token) {
  const response = await fetch(url, {
    method: "POST", signal: AbortSignal.timeout(30000),
    headers: token ? { authorization: "Bearer " + token, "content-type": "application/json" } : undefined,
    body: token ? JSON.stringify(body) : body,
  });
  if (!response.ok) throw Error(new URL(url).hostname + " returned HTTP " + response.status + ". Check read access and the selected property.");
  return response.json();
}

export async function googleReport(site, {includeEvents = false} = {}) {
  const gcloud = process.env.CLOUDSDK_CONFIG || (process.platform === "win32"
    ? join(process.env.APPDATA, "gcloud") : join(homedir(), ".config", "gcloud"));
  const credentials = JSON.parse(await readFile(process.env.GOOGLE_APPLICATION_CREDENTIALS || join(gcloud, "application_default_credentials.json"), "utf8"));
  if (credentials.type !== "authorized_user" || !credentials.refresh_token || !credentials.client_id || !credentials.client_secret)
    throw Error("Use an authorized-user Google ADC file or import evidence from the agent.");
  const { access_token: token } = await request("https://oauth2.googleapis.com/token", new URLSearchParams({
    grant_type: "refresh_token", client_id: credentials.client_id, client_secret: credentials.client_secret, refresh_token: credentials.refresh_token,
  }));
  if (!token) throw Error("Google did not return an access token.");
  const day = 86400000;
  const now = Date.now();
  const date = offset => new Date(now - offset * day).toISOString().slice(0,10);
  const report = { page: site.page, from: date(31), through: date(4) };
  const prior = { page: site.page, from: date(59), through: date(32) };
  const failures = [];
  const extra = [];
  if (site.searchConsoleProperty) {
    try {
      const search = (period, dimensions) => request("https://www.googleapis.com/webmasters/v3/sites/" + encodeURIComponent(site.searchConsoleProperty) + "/searchAnalytics/query", {
        startDate: period.from, endDate: period.through, type: "web", dataState: "final", dimensions,
        dimensionFilterGroups: [{ filters: [{ dimension: "page", operator: "equals", expression: site.page }] }],
      }, token);
      const totals = async period => {
        const row = (await search(period)).rows?.[0];
        period.gsc = row ? { property: site.searchConsoleProperty, clicks: row.clicks, impressions: row.impressions, position: row.position } : { property: site.searchConsoleProperty, status: "no rows" };
      };
      await totals(report);
      extra.push(() => totals(prior));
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
        dateRanges: [{ startDate: period.from, endDate: period.through }], metrics: [{ name: "sessions" }],
        dimensionFilter: { filter: { fieldName: "sessionDefaultChannelGroup", stringFilter: { matchType: "EXACT", value: "Organic Search" } } },
      }, token);
      const traffic = async period => {
        const row = (await organic(period)).rows?.[0];
        period.ga4 = row ? { property: site.ga4Property, organicSessions: Number(row.metricValues[0].value) } : { property: site.ga4Property, status: "no rows" };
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

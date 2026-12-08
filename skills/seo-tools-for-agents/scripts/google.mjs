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
  const date = offset => new Date(Date.now() - offset * day).toISOString().slice(0,10);
  const report = { page: site.page, from: date(31), through: date(4) };
  const failures = [];
  if (site.searchConsoleProperty) {
    try {
      const result = await request("https://www.googleapis.com/webmasters/v3/sites/" + encodeURIComponent(site.searchConsoleProperty) + "/searchAnalytics/query", {
        startDate: report.from, endDate: report.through, type: "web", dataState: "final",
        dimensionFilterGroups: [{ filters: [{ dimension: "page", operator: "equals", expression: site.page }] }],
      }, token);
      const row = result.rows?.[0];
      report.gsc = row ? { property: site.searchConsoleProperty, clicks: row.clicks, impressions: row.impressions, position: row.position } : { property: site.searchConsoleProperty, status: "no rows" };
    } catch (error) { failures.push(error.message); }
  }
  if (site.ga4Property) {
    try {
      if (!/^\d+$/.test(String(site.ga4Property))) throw Error("Use the numeric GA4 property ID.");
      const result = await request("https://analyticsdata.googleapis.com/v1beta/properties/" + site.ga4Property + ":runReport", {
        dateRanges: [{ startDate: report.from, endDate: report.through }], metrics: [{ name: "sessions" }],
        dimensionFilter: { filter: { fieldName: "sessionDefaultChannelGroup", stringFilter: { matchType: "EXACT", value: "Organic Search" } } },
      }, token);
      const row = result.rows?.[0];
      report.ga4 = row ? { property: site.ga4Property, organicSessions: Number(row.metricValues[0].value) } : { property: site.ga4Property, status: "no rows" };
      const totals = await request("https://analyticsdata.googleapis.com/v1beta/properties/" + site.ga4Property + ":runReport", {
        dateRanges: [{ startDate: report.from, endDate: report.through }],
        metrics: [{ name: "sessions" }, { name: "engagedSessions" }],
      }, token);
      if (totals.rows?.length) {
        const [sessions, engaged] = totals.rows[0].metricValues;
        report.ga4.totalSessions = Number(sessions.value);
        report.ga4.engagedSessions = Number(engaged.value);
      } else report.ga4.totalStatus = "no rows";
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
  return {report, failures};
}

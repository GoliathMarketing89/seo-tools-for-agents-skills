import test from "node:test";
import assert from "node:assert/strict";
import {mkdtemp,writeFile,rm} from "node:fs/promises";
import {join} from "node:path";
import {tmpdir} from "node:os";
import {googleReport} from "../skills/seo-tools-for-agents/scripts/google.mjs";

test("Google reads two adjacent periods, tolerates missing daily rows and preserves the exact URL filter", async t => {
  const tmp = await mkdtemp(join(tmpdir(), "stfa-google-"));
  const key = process.env.GOOGLE_APPLICATION_CREDENTIALS;
  t.after(async () => {
    if (key === undefined) delete process.env.GOOGLE_APPLICATION_CREDENTIALS;
    else process.env.GOOGLE_APPLICATION_CREDENTIALS = key;
    await rm(tmp,{recursive:true,force:true});
  });
  process.env.GOOGLE_APPLICATION_CREDENTIALS = join(tmp,"mock.json");
  await writeFile(process.env.GOOGLE_APPLICATION_CREDENTIALS,JSON.stringify({type:"authorized_user",refresh_token:"fixture",client_id:"mock",client_secret:"mock"}));
  const site = {page:"https://example.com/a",ga4Property:"123",searchConsoleProperty:"sc-domain:example.com"};
  let fail = false;
  const calls = [];
  t.mock.method(globalThis,"fetch",async (url,init) => {
    if (url.includes("oauth2.")) return Response.json({access_token:"mock"});
    const body = JSON.parse(init.body);
    calls.push(body);
    if (body.dateRanges) return Response.json({rows:[{metricValues:[{value:"7"},{value:"5"}]}]});
    if (body.dimensions && fail) throw Error("Daily report unavailable");
    return Response.json({rows:[{keys:[body.startDate],clicks:2,impressions:17,position:3}]});
  });
  for (fail of [false,true]) {
    const {report,previous,failures} = await googleReport(site);
    assert.equal(report.gsc.daily?.length,fail ? undefined : 1);
    assert.equal(report.gsc.clicks,2);
    assert.equal(previous.ga4.engagedSessions,5);
    assert.equal(previous.gsc.clicks,2);
    assert.equal(Date.parse(report.from)-Date.parse(previous.through),86400000);
    assert.equal(Date.parse(report.from)-Date.parse(previous.from),28*86400000);
    assert.deepEqual(failures,[]);
  }
  for (const read of calls.filter(body=>body.startDate)) {
    assert.equal(read.dimensionFilterGroups[0].filters[0].expression,site.page);
    assert.equal(read.dataState,"final");
  }
});

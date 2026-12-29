import test from "node:test";
import assert from "node:assert/strict";
import {mkdtemp,writeFile,rm} from "node:fs/promises";
import {join} from "node:path";
import {tmpdir} from "node:os";
import {googleReport} from "../skills/seo-tools-for-agents/scripts/google.mjs";
import {validateBreakdowns} from "../skills/seo-tools-for-agents/scripts/tracking.mjs";

test("long Google queries retain distinct full text and work with older dashboards",async t=>{
  const texts=["a".repeat(305)+"1","a".repeat(305)+"2"];
  const site={page:"https://example.com/",searchConsoleProperty:"sc-domain:example.com"};
  t.mock.method(globalThis,"fetch",async (url,init)=>{
    const {dimensions}=JSON.parse(init.body);
    return Response.json({rows:dimensions?.[0]==="query"?texts.map(q=>({keys:[q],clicks:0,impressions:1,position:3})):[]});
  });
  const {report}=await googleReport(site,{accessToken:"fixture",tracking:{keywords:[],sitewide:true,changes:[]}});
  const queries=report.gsc.discovery;
  assert.deepEqual(queries.map(q=>q.fullQuery),texts);
  assert.ok(queries.every(q=>q.query.length<=300));
  assert.notEqual(queries[0].query,queries[1].query);
  validateBreakdowns({queries},site);
  assert.throws(()=>validateBreakdowns({queries:[{...queries[0],fullQuery:42}]},site));
});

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
  calls.length=0;
  const change = {page:"https://example.com/edited",date:"2024-03-01",note:"Updated title"};
  const tracking={keywords:["c++","local (seo)"],sitewide:true,changes:[change]};
  fail=false;
  const result=await googleReport(site,{tracking});
  const pages=calls.filter(c=>c.dimensions?.[0]==="page");
  assert.equal(pages.length,2);
  assert.ok(pages.every(c=>c.rowLimit===25000 && !c.dimensionFilterGroups));
  const queries=calls.filter(c=>c.dimensions?.[0]==="query" && c.dimensionFilterGroups);
  assert.equal(calls.filter(c=>c.dimensions?.[0]==="query" && !c.dimensionFilterGroups).length,2);
  assert.equal(result.report.gsc.site.impressions,17);
  assert.equal(result.previous.gsc.site.daily.length,1);
  assert.equal(result.report.ga4.organicKeyEvents,5);
  assert.ok(calls.filter(c=>c.dimensionFilter).every(c=>c.metrics[1].name==="keyEvents" &&
    c.dimensionFilter.filter.stringFilter.value==="Organic Search"));
  const weekly=await googleReport({...site,reportDays:7});
  assert.equal(Date.parse(weekly.report.from)-Date.parse(weekly.previous.from),7*86400000);
  assert.equal(queries.length,2);
  assert.equal(queries[0].dimensionFilterGroups[0].filters[0].expression,"(?i)^(c\\+\\+|local \\(seo\\))$");
  assert.equal(result.report.gsc.edits[0].before.through,"2024-02-29");
  assert.equal(result.report.gsc.edits[0].after.from,"2024-03-02");
  assert.equal(calls.filter(c=>c.dimensionFilterGroups?.[0].filters[0].expression===change.page).length,2);
  const cached=await googleReport(site,{tracking,savedEdits:result.report.gsc.edits});
  assert.equal(cached.report.gsc.edits,undefined);
});

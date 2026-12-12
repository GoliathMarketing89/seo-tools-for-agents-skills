import test from "node:test";
import assert from "node:assert/strict";
import {emptyTracking, updateTracking, validateBreakdowns, windows, pageChanges, mergeEdits} from "../skills/seo-tools-for-agents/scripts/tracking.mjs";
import {dashboard} from "../skills/seo-tools-for-agents/scripts/dashboard.mjs";

const site = {page:"https://store.example.com/service",searchConsoleProperty:"sc-domain:example.com",goal:"Calls"};
const row = (page,clicks)=>({page,clicks,impressions:50,position:7});
const entry = {page:site.page,date:"2024-03-01",note:"Changed <title>"};
test("tracking is opt-in, scoped to the project and preserves the original state",()=>{
  const start = emptyTracking();
  const next = updateTracking(start,site,{action:"watch",keyword:"  SEO (local) "});
  assert.deepEqual(next.keywords,["seo (local)"]);
  assert.deepEqual(start,emptyTracking());
  assert.throws(()=>updateTracking(next,site,{action:"watch",keyword:"seo (local)"}));
  assert.equal(updateTracking(next,site,{action:"enable"}).sitewide,true);
  for (const input of [{date:"2025-02-29"},{date:"2999-12-30"},{page:"https://example.com.evil.test/a"},{page:"javascript:void(0)"},{note:" "}]) {
    assert.throws(()=>updateTracking(start,site,{action:"log",...entry,...input}));
  }
  const tracking = updateTracking(next,site,{action:"log",...entry});
  assert.throws(()=>updateTracking(tracking,site,{action:"log",...entry}));
  assert.deepEqual(updateTracking(tracking,site,{action:"remove",...entry}),next);
  const html = dashboard({site,tracking,mode:"import",jobs:[],checks:[]});
  assert.ok(html.includes("Changed &lt;title&gt;"));
  assert.ok(!html.includes("Changed <title>"));
});
test("page changes rank matched rows, preserve zeros and never turn missing pages into losses",()=>{
  const result = pageChanges([row("a",0),row("b",8),row("c",15),row("new",100),row("equal",3)],
    [row("b",7),row("c",0),row("a",18),row("gone",40),row("equal",3)]);
  assert.deepEqual(result.wins.map(r=>r.delta),[15,1]);
  assert.deepEqual(result.losses.map(r=>r.delta),[-18]);
  assert.equal(result.unmatched,2);
  assert.equal(result.matched,4);
});
test("comparisons skip the edit day across leap years and reject malformed or cross-property inputs",()=>{
  const ranges = windows(entry.date);
  assert.deepEqual(ranges,{before:{from:"2024-02-02",through:"2024-02-29"},after:{from:"2024-03-02",through:"2024-03-29"}});
  const e = {...entry,before:{...ranges.before,clicks:0,impressions:20},after:{...ranges.after,clicks:2,impressions:30}};
  validateBreakdowns({edits:[e]},site);
  assert.deepEqual(mergeEdits([e],[],{changes:[entry]}),[e]);
  assert.deepEqual(mergeEdits([],[e],{changes:[]}),[]);
  for(const input of [{edits:[{...e,after:{...e.after,from:entry.date}}]},
    {pages:[row("https://other.test/",1)]},{pages:[row(site.page,1),row(site.page,2)]},
    {queries:[{query:"a",clicks:-1,impressions:10}]}]) assert.throws(()=>validateBreakdowns(input,site));
});

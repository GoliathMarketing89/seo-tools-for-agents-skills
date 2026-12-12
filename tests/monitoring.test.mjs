import test from "node:test";
import assert from "node:assert/strict";
import {mkdtempSync,writeFileSync,readFileSync,rmSync} from "node:fs";
import {join} from "node:path";
import {tmpdir} from "node:os";
import {monitoring,saveLocal} from "../skills/seo-tools-for-agents/scripts/monitoring.mjs";
import {dashboard} from "../skills/seo-tools-for-agents/scripts/dashboard.mjs";

const key="m".repeat(43),url="https://example.com/repair";
test("verification uses a stable run ID, preserves unknown outcomes and refreshes alert state",async()=>{
  const writes=[];
  let status="in_progress";
  const request=async(target,opts)=>{
    assert.equal(opts.redirect,"error");
    assert.equal(opts.headers.authorization,"Bearer "+key);
    assert.ok(!target.includes(key));
    if(target.endsWith("/sync"))return Response.json({connected:true});
    writes.push(opts.headers["idempotency-key"]);
    return Response.json({url,status});
  };
  const check=()=>monitoring(["verify",url,"after-release-1"],key,request);
  assert.equal((await check()).pending,true);
  status="unknown";assert.equal((await check()).verified,false);
  status="baseline_saved";assert.equal((await check()).verified,false);
  status="matches_baseline";assert.equal((await check()).verified,true);
  assert.deepEqual([...new Set(writes)],["after-release-1"]);
  await assert.rejects(monitoring(["verify",url,""],key,request));
});
test("only project URLs and non-secret statuses reach the private dashboard",async t=>{
  const tmp=mkdtempSync(join(tmpdir(),"monitoring-"));
  t.after(()=>rmSync(tmp,{recursive:true,force:true}));
  const site={page:url,goal:"Bookings"};
  writeFileSync(join(tmp,"site.json"),JSON.stringify(site));
  const data=await monitoring(["status"],key,async()=>Response.json({
    pages:[{url,latest:{status:"regression",finding:{code:"NEW_NOINDEX"}}},{url:"https://another.test/"}],
    history:[{url,checked_at:"2026-01-02T12:00:00Z",detail:key}]
  }));
  assert.equal(saveLocal(tmp,data),1);
  const snapshot=JSON.parse(readFileSync(join(tmp,"monitoring.json")));
  const html=dashboard({site,mode:"snapshot",address:"http://localhost/",jobs:[],checks:[],monitoring:snapshot});
  assert.match(html,/NEW NOINDEX/);assert.match(html,/Copy repair request/);
  assert.ok(!html.includes(key)&&!html.includes("another.test"));
});

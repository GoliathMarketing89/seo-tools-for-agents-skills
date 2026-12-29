import test from "node:test";
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath, pathToFileURL } from "node:url";
import { googleConnection, scopes, sealedGrant } from "../skills/seo-tools-for-agents/scripts/google-access.mjs";
import { randomBytes } from "node:crypto";
import { dispatch } from "../skills/seo-tools-for-agents/scripts/google-mcp.mjs";

const client={installed:{client_id:"test.apps.googleusercontent.com",client_secret:"desktop-fixture"}};
const page="https://example.com/service";

function testKey(t) {
  const original=process.env.STFA_GOOGLE_GRANT_KEY;
  t.after(()=>{
    if (original===undefined) delete process.env.STFA_GOOGLE_GRANT_KEY;
    else process.env.STFA_GOOGLE_GRANT_KEY=original;
  });
  process.env.STFA_GOOGLE_GRANT_KEY=randomBytes(32).toString("hex");
}

test("portable token storage requires a key and authenticates the workspace",t=>{
  testKey(t);
  const data="refresh-fixture";
  const encrypted=sealedGrant(data,"workspace-A");
  assert.ok(!encrypted.includes(data));
  assert.notEqual(encrypted,sealedGrant(data,"workspace-A"));
  assert.equal(sealedGrant(encrypted,"workspace-A",true),data);
  assert.throws(()=>sealedGrant(encrypted,"workspace-B",true));
  assert.throws(()=>sealedGrant(data,"workspace-A",true));
  delete process.env.STFA_GOOGLE_GRANT_KEY;
  assert.throws(()=>sealedGrant(data,"workspace-A"),/secret manager/);
});

test("Google revocation is explicit, POST-only and retryable on failure",async t=>{
  let removed=false,ok=false,attempts=0;
  const store={get:()=>({refresh_token:"fixture"}),remove:()=>{removed=true;}};
  const flow=googleConnection(".","http://127.0.0.1:18888",store);
  t.mock.method(globalThis,"fetch",async(url,init)=>{
    attempts++;
    assert.equal(url,"https://oauth2.googleapis.com/revoke");
    assert.equal(init.method,"POST");
    assert.equal(init.redirect,"error");
    assert.equal(init.body.get("token"),"fixture");
    return new Response("",{status:ok?200:503});
  });
  await flow.disconnect();
  assert.equal(attempts,0);
  assert.equal(removed,true);
  removed=false;
  await assert.rejects(flow.disconnect(true),/did not confirm/);
  assert.equal(removed,false);
  ok=true;
  await flow.disconnect(true);
  assert.equal(removed,true);
  assert.equal(attempts,2);
});

test("rejects partial or expanded grants, non-Google desktop clients and stale state",async t=>{
  testKey(t);
  const flow=googleConnection(".","http://127.0.0.1:18888",{exists:()=>false});
  assert.throws(()=>flow.start(page,{web:client.installed}),/Desktop/);
  let scope;
  t.mock.method(globalThis,"fetch",async()=>Response.json({access_token:"fake",scope}));
  for (scope of [scopes[0],[...scopes,"other"].join(" ")]) {
    const {url,browser}=flow.start(page,client);
    const state=new URL(url).searchParams.get("state");
    const params=new URLSearchParams({state,code:"fixture"});
    await assert.rejects(flow.callback("wrong",params),/expired/);
    await assert.rejects(flow.callback(browser,params),/permissions/);
    await assert.rejects(flow.callback(browser,params),/expired/);
  }
  const result=await dispatch(".",{jsonrpc:"2.0",method:"tools/list",id:1});
  assert.equal(result.result.tools.length,4);
  assert.ok(result.result.tools.every(t=>t.annotations.readOnlyHint && !t.inputSchema.additionalProperties));
});

const mock=`
import assert from "node:assert/strict";
globalThis.fetch=async (url,init)=>{
  if(url==="https://oauth2.googleapis.com/token") {
    if (init.body.get("grant_type")==="authorization_code") {
      assert.ok(init.body.get("code_verifier").length>=43);
      assert.equal(init.body.get("code"),"mock-code");
    } else assert.equal(init.body.get("refresh_token"),"refresh-fixture");
    return Response.json({access_token:"access-fixture",refresh_token:"refresh-fixture",scope:${JSON.stringify(scopes.join(" "))}});
  }
  assert.equal(init.headers.authorization,"Bearer access-fixture");
  if (url.endsWith("/v3/sites")) return Response.json({siteEntry:[
    {siteUrl:"sc-domain:example.com",permissionLevel:"siteOwner"},
    {siteUrl:"sc-domain:unrelated.example",permissionLevel:"siteOwner"},
    {siteUrl:"https://example.com/",permissionLevel:"siteUnverifiedUser"}]});
  if (url.includes("accountSummaries")) return Response.json(url.includes("pageToken=")?
    {accountSummaries:[{displayName:"Client",propertySummaries:[{property:"properties/123",displayName:"Website"}]}]}:
    {accountSummaries:[],nextPageToken:"next"});
  const body=JSON.parse(init.body);
  if (url.includes("/sites/sc-domain%3Aexample.com/searchAnalytics/query")) {
    assert.equal(body.dataState,"final");
    const key={page:"https://example.com/service",date:body.startDate,query:"example"}[body.dimensions?.[0]];
    return Response.json({rows:[{keys:[key],impressions:110,position:5,clicks:11}]});
  }
  assert.ok(url.endsWith("/properties/123:runReport"));
  if (body.dimensions?.[0]?.name==="eventName") return Response.json({rows:[]});
  return Response.json({rows:[{metricValues:[{value:"16"},{value:"2"}]}]});
};`;

test("one desktop authorization feeds dashboard and installed stdio agent, with project pinning and disconnect", {timeout:180000},async t=>{
  const dir=mkdtempSync(join(tmpdir(),"stfa-google-test-"));
  const folder=join(dir,"client project"),root=join(folder,"seo-workspace");
  const preload=join(dir,"mock.mjs");
  writeFileSync(preload,mock);
  mkdirSync(join(folder,".codex"),{recursive:true});
  const config=join(folder,".codex","config.toml");
  writeFileSync(config,"[mcp_servers.other]\ncommand = 'existing'\n");
  writeFileSync(join(folder,".mcp.json"),JSON.stringify({mcpServers:{other:{command:"existing"}}}));
  const env={...process.env,STFA_GOOGLE_GRANT_KEY:randomBytes(32).toString("hex"),LOCALAPPDATA:dir,XDG_CONFIG_HOME:dir,STFA_GOOGLE_CLIENT_FILE:join(dir,"missing"),
    NODE_OPTIONS:"--import="+pathToFileURL(preload).href};
  const child=spawn(process.execPath,[fileURLToPath(new URL("../install.mjs",import.meta.url)),folder,page,"Calls"],{env});
  let error="";
  child.stderr.on("data",d=>error+=d);
  t.after(async()=>{
    if(child.exitCode===null) await new Promise(ok=>{child.once("exit",ok);child.kill();});
    rmSync(dir,{recursive:true,force:true});
  });
  const address=await new Promise((ok,fail)=>{
    child.stdout.on("data",d=>{const m=String(d).match(/http:\/\/127\.0\.0\.1:\d+\/[a-f0-9]+\//);if(m)ok(m[0]);});
    child.once("exit",()=>fail(Error(error)));
  });
  const read=file=>readFileSync(join(root,file),"utf8");
  const {origin}=new URL(address);
  let cookie="";
  // Synchronous stdio client runs can outlive an idle HTTP keep-alive socket.
  const post=(api,data={})=>fetch(address+api,{method:"POST",headers:{origin,cookie,connection:"close","X-Workspace-Action":api==="refresh"?"analytics":api},body:JSON.stringify(data)});
  const {mcpServers}=JSON.parse(readFileSync(join(folder,".mcp.json")));
  assert.equal(mcpServers.other.command,"existing");
  assert.match(readFileSync(config,"utf8"),/servers.other[\s\S]+servers.stfa-google/);
  const server=mcpServers["stfa-google"];
  const agent=(name,args={})=>{
    const lines=[{method:"initialize",id:1,params:{protocolVersion:"2025-11-25"}},{method:"notifications/initialized"},
      {method:"tools/call",params:{name,arguments:args},id:2}];
    const result=spawnSync(server.command,server.args,{env,encoding:"utf8",input:lines.map(v=>JSON.stringify({jsonrpc:"2.0",...v})).join("\n")+"\n"});
    assert.equal(result.status,0,result.stderr);
    assert.doesNotMatch(result.stdout,/access-fixture|refresh-fixture|desktop-fixture/);
    return JSON.parse(result.stdout.trim().split("\n").at(-1)).result;
  };
  assert.equal(agent("seo_google_report").isError,true);
  const html=await (await fetch(address,{headers:{connection:"close"}})).text();
  assert.match(html,/id="google-agent-consent"/);
  assert.match(html,/How we use and delete Google data/);
  assert.equal((await post("google-start",{client})).status,400);
  const start=await post("google-start",{client,allowAgentReports:true});
  cookie=start.headers.get("set-cookie").split(";")[0];
  const url=new URL((await start.json()).url);
  assert.equal(url.origin,"https://accounts.google.com");
  assert.equal(url.searchParams.get("scope"),scopes.join(" "));
  assert.equal(url.searchParams.get("code_challenge_method"),"S256");
  const callback=state=>fetch(url.searchParams.get("redirect_uri")+"?code=mock-code&state="+state,{headers:{cookie,connection:"close"},redirect:"manual"});
  assert.equal((await callback("wrong")).status,400);
  const response=await callback(url.searchParams.get("state"));
  assert.equal(response.status,303,await response.text());
  const {choices}=await (await post("google-status")).json();
  assert.deepEqual(choices.search,["sc-domain:example.com"]);
  assert.equal(choices.analytics[0].id,"123");
  const selection={ticket:choices.ticket,searchConsoleProperty:choices.search[0],ga4Property:"123",reportDays:28};
  assert.equal((await post("google-select",{...selection,ga4Property:"999"})).status,400);
  const linked=await post("google-select",selection);
  assert.equal(linked.status,200,await linked.text());
  assert.match(await (await fetch(address,{headers:{connection:"close"}})).text(),/Revoke at Google/);
  assert.equal((await post("google-disconnect",{revoke:"false"})).status,400);
  assert.equal((await post("google-select",selection)).status,400);
  assert.equal(JSON.parse(read("evidence.json")).ga4.organicKeyEvents,2);
  assert.equal((await post("google-period",{reportDays:7})).status,200);
  const refreshed=await post("refresh");
  assert.equal(refreshed.status,200,refreshed.ok?"":await refreshed.text());
  const current=JSON.parse(read("evidence.json"));
  assert.equal(Date.parse(current.through)-Date.parse(current.from),6*86400000);
  assert.equal(current.gsc.site.impressions,110);
  const dates={from:"2025-01-01",through:"2025-01-28"};
  const readResult=(name,args)=>JSON.parse(agent(name,args).content[0].text);
  assert.equal(readResult("seo_search_console",{...dates,dimension:"query"}).property,selection.searchConsoleProperty);
  assert.equal(readResult("seo_analytics",{...dates,dimension:"date"}).property,"123");
  assert.equal(agent("seo_analytics",{...dates,dimension:"date",property:"999"}).isError,true);
  assert.equal(agent("seo_analytics",{...dates,dimension:"email"}).isError,true);
  assert.equal(agent("write").isError,true);
  const site=read("site.json");
  writeFileSync(join(root,"site.json"),JSON.stringify({...JSON.parse(site),ga4Property:"777"}));
  assert.equal(agent("seo_google_report").isError,true);
  writeFileSync(join(root,"site.json"),site);
  assert.doesNotMatch(read("dashboard.html")+site+read("evidence.json")+readFileSync(config,"utf8"),/access-fixture|refresh-fixture|desktop-fixture/);
  assert.equal((await post("google-disconnect")).status,200);
  assert.equal(agent("seo_google_report").isError,true);
  assert.equal((await (await post("google-status")).json()).linked,false);
  assert.ok(existsSync(join(root,"evidence.json")));
});

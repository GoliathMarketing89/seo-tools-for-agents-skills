import test from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, existsSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { planTask, queueRevision } from "../skills/seo-tools-for-agents/scripts/work-queue.mjs";

test("GitHub install starts a private workspace and persists plans, sources and provider imports", {timeout:15000}, async t=>{
  const project=mkdtempSync(join(tmpdir(),"stfa install "));
  const page="https://example.com/test";
  const child=spawn(process.execPath,[fileURLToPath(new URL("../install.mjs",import.meta.url)),project,page,"More calls"]);
  t.after(async()=>{
    if (child.exitCode===null) await new Promise(done=>{child.once("exit",done); child.kill();});
    rmSync(project,{recursive:true,force:true});
  });
  let errors="";
  child.stderr.on("data",d=>errors+=d);
  const url=await new Promise((resolve,reject)=>{
    let message="";
    child.stdout.on("data",chunk=>{
      message+=chunk;
      const match=message.match(/http:\/\/127\.0\.0\.1:\d+\/[0-9a-f]+\//);
      if(match) resolve(match[0]);
    });
    child.once("exit",()=>reject(Error(errors)));
  });
  const root=join(project,"seo-workspace");
  const file=name=>readFileSync(join(root,name),"utf8");
  const jobs=()=>JSON.parse(file("work.json"));
  const post=(route,data,origin=new URL(url).origin)=>fetch(url+route,{
    method:"POST",headers:{origin,"X-Workspace-Action":route==="import"?"analytics":route},body:JSON.stringify(data)
  });
  assert.equal(file(".gitignore").trim(),"*");
  assert.ok(existsSync(join(project,".agents/skills/seo-keyword-research/SKILL.md")));
  assert.equal(jobs().length,6);
  assert.match(file("dashboard.html"),/Offline snapshot/);
  const task={revision:queueRevision(jobs()),index:null,action:"Check <page>",evidence:"sample",status:"in progress",skill:"seo-technical-audit",due:"2027-02-25"};
  assert.equal((await post("plan",task,"https://other.example")).status,403);
  assert.equal((await post("plan",task)).status,200);
  assert.equal((await post("plan",task)).status,400);
  assert.equal(jobs().length,7);
  assert.match(file("dashboard.html"),/Check &lt;page&gt;/);
  assert.throws(()=>planTask(jobs(),{...task,revision:queueRevision(jobs()),due:"2027-02-30"},"today"));
  assert.throws(()=>planTask(jobs(),{...task,revision:queueRevision(jobs()),status:"done"},"today"));
  const provider={page,source:"CRM",title:"Leads",period:"May",columns:["Sales"],rows:[[2]]};
  assert.equal((await post("provider",{...provider,page:"https://other.example/"})).status,400);
  assert.equal((await post("provider",provider)).status,200);
  assert.equal((await post("provider",{...provider,rows:[["<script>"]]})).status,200);
  assert.equal(JSON.parse(file("custom-reports.json")).length,1);
  assert.match(file("dashboard.html"),/&lt;script&gt;/);
  const settings={ga4Property:"123",searchConsoleProperty:"sc-domain:example.com",reportDays:28,googleAuth:"agent-import"};
  assert.equal((await post("sources",{...settings,searchConsoleProperty:"sc-domain:other.example"})).status,400);
  assert.equal((await post("sources",settings)).status,200);
  const report={page,from:"2025-01-01",through:"2025-01-28",gsc:{property:settings.searchConsoleProperty,clicks:2,impressions:12,
    site:{clicks:35,impressions:735}},ga4:{property:"123",organicSessions:44,organicKeyEvents:0}};
  assert.equal((await post("import",report)).status,200);
  assert.match(file("dashboard.html"),/>735</);
  report.gsc.site.daily=[];
  assert.equal((await post("import",report)).status,400);
  delete report.gsc.site.daily;
  report.ga4.organicKeyEvents=-1;
  assert.equal((await post("import",report)).status,400);
  assert.equal(JSON.parse(file("evidence.json")).ga4.organicKeyEvents,0);
});

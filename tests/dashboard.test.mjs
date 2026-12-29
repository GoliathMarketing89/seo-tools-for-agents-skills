import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { dashboardAddress, serveDashboard } from "../skills/seo-tools-for-agents/scripts/dashboard-server.mjs";

test("dashboard reads the connector once per refresh and keeps imports distinct", async t => {
  const folder = "client-" + randomUUID();
  const address = dashboardAddress(folder);
  let mode = "google";
  let reads = 0;
  let saved = null;
  const server = await serveDashboard(folder, [], {
    mode: () => mode, html: () => "<p>Reads " + reads + "</p>",
    refresh: async () => { reads++; }, save: report => { saved = report; },
  });
  t.after(() => server.close());
  const post = (route, body) => fetch(address + route, {
    method:"POST", headers:{Origin:new URL(address).origin,"X-Workspace-Action":"analytics"},
    body,
  });
  assert.equal(await (await post("refresh")).text(),"<p>Reads 1</p>");
  mode = "import";
  assert.equal((await post("refresh")).status,404);
  assert.equal((await post("import","bad json")).status,400);
  assert.equal(saved,null);
  assert.equal((await post("import",JSON.stringify({sample:true}))).status,200);
  assert.deepEqual(saved,{sample:true});
  assert.equal(reads,1);
});

test("only the approved provider command can populate other data sources", async t => {
  const {mkdtempSync,rmSync}=await import("node:fs");
  const {tmpdir}=await import("node:os");
  const {join}=await import("node:path");
  const folder=mkdtempSync(join(tmpdir(),"stfa-provider-"));
  const address=dashboardAddress(folder);
  let report;
  const server=await serveDashboard(folder,["--provider",process.execPath,"-e",'console.log(JSON.stringify([{source:"test"}]))'],{
    mode:()=>"import",html:(_,available)=>String(available),provider:input=>{report=input;}
  });
  t.after(()=>{server.close();rmSync(folder,{recursive:true,force:true});});
  const post=origin=>fetch(address+"sync-provider",{method:"POST",headers:{Origin:origin,"X-Workspace-Action":"sync-provider"}});
  assert.equal((await post("https://example.com")).status,403);
  assert.equal(report,undefined);
  assert.equal(await (await post(new URL(address).origin)).text(),"true");
  assert.deepEqual(report,[{source:"test"}]);
});

import { readFileSync,writeFileSync,renameSync } from "node:fs";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { belongs } from "./tracking.mjs";

const monitor="https://monitor.seotoolsforagents.com/api/seo-pilot";
const alerts="https://alerts.seotoolsforagents.com";
async function call(request,url,key,options={}){
  const response=await request(url,{redirect:"error",signal:AbortSignal.timeout(30000),...options,
    headers:{authorization:"Bearer "+key,...options.headers}});
  if(response.status===401)throw Error("Check your active plan and monitoring key.");
  if(response.status===403)throw Error("Only check an approved URL on this account.");
  if(response.status===409)throw Error("This run ID belongs to a different URL.");
  if(response.status===429)throw Error("On-demand limit reached. Daily monitoring continues.");
  if(!response.ok)throw Error("Monitoring unavailable. Retry using the same run ID.");
  return response.json();
}

export async function monitoring([action,page,run],key,request=fetch){
  if(!/^[a-zA-Z0-9_-]{43,128}$/.test(key||""))throw Error("Load SEO_PILOT_KEY from the existing secret store.");
  if(action==="pair"){
    const reply=await call(request,alerts+"/api/pair",key,{method:"POST"});
    if(!reply.link?.startsWith(alerts+"/#pair="))throw Error("Could not get a private browser link.");
    return {link:reply.link,expires:reply.expires};
  }
  if(action==="status"){
    const data=await call(request,monitor,key);
    return {plan:data.planId,pages:data.pages.map(({url,baseline,latest})=>({
      url,baseline,latest,check:data.history.find(h=>h.url===url) || null
    }))};
  }
  if(action!=="verify" || !/^https:\/\//.test(page) || !/^[A-Za-z0-9._:-]{1,128}$/.test(run||""))
    throw Error("Use status, pair, sync FOLDER or verify HTTPS_URL RUN_ID.");
  const result=await call(request,monitor,key,{method:"POST",headers:{"content-type":"application/json","idempotency-key":run},body:JSON.stringify({url:page})});
  if(result.status==="in_progress")return {pending:true,run,retry:"Repeat the same command with the same ID."};
  if(result.url!==page||!["regression","unknown","matches_baseline","baseline_saved"].includes(result.status))throw Error("Unexpected verification result.");
  let refreshed=false;
  try{refreshed=(await call(request,alerts+"/api/sync",key,{method:"POST"})).connected===true}catch{}
  return {url:page,run,status:result.status,verified:result.status==="matches_baseline",finding:result.finding,current:result.current,baseline:result.baseline,refreshed};
}

export function saveLocal(folder,data){
  const site=JSON.parse(readFileSync(join(folder,"site.json"),"utf8"));
  const pages=data.pages.filter(p=>belongs(p.url,site)).map(({url,latest,check})=>({
    url,status:latest?.status || "waiting",code:latest?.finding?.code,at:check?.checked_at
  }));
  if(!pages.length)throw Error("No monitored pages match this local project.");
  const file=join(folder,"monitoring.json");
  const tmp=file+"."+randomUUID()+".tmp";
  writeFileSync(tmp,JSON.stringify({synced:new Date().toISOString(),pages}),{mode:0o600});
  renameSync(tmp,file);
  return pages.length;
}

if(import.meta.main){
  const args=process.argv.slice(2);
  try{
    if(args[0]==="sync" && args[1]){
      const saved=saveLocal(args[1],await monitoring(["status"],process.env.SEO_PILOT_KEY));
      execFileSync(process.execPath,[fileURLToPath(new URL("./workspace.mjs",import.meta.url)),"render",args[1]]);
      console.log("Updated the dashboard for "+saved+" monitored pages.");
    }else console.log(JSON.stringify(await monitoring(args,process.env.SEO_PILOT_KEY),null,2));
  }catch(error){console.error(error.message);process.exitCode=1}
}

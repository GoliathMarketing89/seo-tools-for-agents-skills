// Private stdio server. Only the installer supplies the workspace path.
// No tool can choose credentials, a Google property, an API URL or a write method.
import { createInterface } from "node:readline";
import { readFileSync, existsSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { credentialStore, workspaceToken } from "./google-access.mjs";
import { googleReport, request } from "./google.mjs";
import { checkTracking, emptyTracking, validateBreakdowns } from "./tracking.mjs";

const properties = {
  from:{type:"string",format:"date"}, through:{type:"string",format:"date"},
  limit:{type:"integer",minimum:1,maximum:1000,default:100},
};
const gscDimensions=["query","page","date","country","device","query,page"];
const gaDimensions=["date","landingPagePlusQueryString","sessionSourceMedium","deviceCategory","country","eventName","total"];
const dimension=values=>({type:"string",enum:values});
function tool(name,description,fields={},required=[]) {
  return {name,description,inputSchema:{type:"object",additionalProperties:false,properties:fields,required},
    annotations:{readOnlyHint:true,destructiveHint:false,idempotentHint:true,openWorldHint:true}};
}
const tools=[
  tool("seo_google_status","Show which properties are selected for this project and whether a local Google grant exists."),
  tool("seo_google_report","Fetch the current SEO dashboard and previous period from both properties. No saved report is changed."),
  tool("seo_search_console","Read finalized Web search data from the selected property. Optional exact page and query filters.",
    {...properties,dimension:dimension(gscDimensions),page:{type:"string"},query:{type:"string"}},["from","through","dimension"]),
  tool("seo_analytics","Read GA4 sessions, engagement and key events, or event counts by eventName. Organic Search by default.",
    {...properties,dimension:dimension(gaDimensions),channel:dimension(["organic","all"])},["from","through","dimension"]),
];
function validate(name,input) {
  const schema=tools.find(t=>t.name===name)?.inputSchema;
  if (!schema || !input || Array.isArray(input) || typeof input!=="object" ||
      schema.required.some(k=>!Object.hasOwn(input,k))) throw Error("Invalid tool or missing report arguments.");
  for (const [key,value] of Object.entries(input)) {
    const field=schema.properties[key];
    if (!Object.hasOwn(schema.properties,key) ||
      (field.type==="integer"? !Number.isInteger(value) || value<1 || value>1000 :
        typeof value!=="string" || !value.trim() || value.length>2048 || field.enum && !field.enum.includes(value)))
      throw Error("Unsupported parameter. Use only the listed filters and dimensions.");
    if (field.format==="date" && (!/^\d{4}-\d{2}-\d{2}$/.test(value) ||
        !Number.isFinite(Date.parse(value)) || new Date(value).toISOString().slice(0,10)!==value))
      throw Error("Use a valid date in YYYY-MM-DD format.");
  }
  if (input.from && (input.from>input.through || input.through>new Date().toISOString().slice(0,10) ||
    Date.parse(input.through)-Date.parse(input.from)>365*86400000)) throw Error("Choose up to 366 days ending by today.");
}

export async function runGoogleTool(root,name,input={},store=credentialStore(root)) {
  validate(name,input);
  const read=(filename,fallback)=>existsSync(join(root,filename))?JSON.parse(readFileSync(join(root,filename),"utf8")):fallback;
  const site=read("site.json");
  if (!site) throw Error("Set up a dashboard for this project first.");
  const {page,ga4Property,searchConsoleProperty}=site;
  if (name==="seo_google_status") return {page,ga4Property,searchConsoleProperty,
    configured:site.googleAuth==="google-mcp" && store.exists(),readOnly:true};
  if (site.googleAuth!=="google-mcp") throw Error("Open Connections in the local dashboard and connect Google.");
  const token=await workspaceToken(site,store);
  if (name==="seo_google_report") {
    const tracking=checkTracking(read("tracking.json",emptyTracking()),site);
    const history=read("edit-results.json");
    const savedEdits=history?.property===searchConsoleProperty?history.edits:[];
    validateBreakdowns({edits:savedEdits},site);
    const includeEvents=read("work.json",[]).some(j=>j.status!=="done" && j.check==="ga4-events");
    return googleReport(site,{tracking,includeEvents,savedEdits,accessToken:token});
  }
  const {from,through,dimension,limit=100}=input;
  if (name==="seo_search_console") {
    const filters=["page","query"].filter(key=>input[key]).map(key=>({dimension:key,operator:"equals",expression:input[key]}));
    const data=await request("https://www.googleapis.com/webmasters/v3/sites/"+encodeURIComponent(searchConsoleProperty)+"/searchAnalytics/query",{
      startDate:from,endDate:through,type:"web",dataState:"final",dimensions:dimension.split(","),rowLimit:limit,
      ...(filters.length?{dimensionFilterGroups:[{filters}]}:{})
    },token);
    return {property:searchConsoleProperty,...input,rows:data.rows||[],limit,dataState:"final"};
  }
  const channel=input.channel||"organic";
  const metrics=dimension==="eventName"?["eventCount","keyEvents"]:["sessions","engagedSessions","keyEvents"];
  const data=await request("https://analyticsdata.googleapis.com/v1beta/properties/"+ga4Property+":runReport",{
    dateRanges:[{startDate:from,endDate:through}],dimensions:dimension==="total"?[]:[{name:dimension}],
    metrics:metrics.map(name=>({name})),limit:String(limit),
    ...(channel==="organic"?{dimensionFilter:{filter:{fieldName:"sessionDefaultChannelGroup",
      stringFilter:{matchType:"EXACT",value:"Organic Search"}}}}:{})
  },token);
  return {property:ga4Property,from,through,dimension,channel,metrics,rows:data.rows||[],rowCount:data.rowCount??0};
}

const info={name:"stfa-google",version:"1.14.0"};
const capabilities={tools:{listChanged:false}};
const versions=["2025-11-25","2025-06-18","2025-03-26","2024-11-05"];
const failure=(id,code,message)=>({jsonrpc:"2.0",id,error:{code,message}});
export async function dispatch(root,packet) {
  if (packet?.jsonrpc!=="2.0" || typeof packet.method!=="string") return failure(null,-32600,"Invalid request");
  const {id,method,params={}}=packet;
  if (id===undefined) return;
  const reply=result=>({jsonrpc:"2.0",id,result});
  if (method==="ping") return reply({});
  if (method==="initialize") return reply({protocolVersion:versions.includes(params?.protocolVersion)?params.protocolVersion:versions[0],capabilities,serverInfo:info});
  if (method==="server/discover") return reply({supportedVersions:["2026-07-28"],capabilities,ttlMs:0,cacheScope:"private",
    _meta:{"io.modelcontextprotocol/serverInfo":info}});
  if (method==="tools/list") return reply({tools});
  if (method!=="tools/call") return failure(id,-32601,"Unknown method");
  try {
    const result=await runGoogleTool(root,params.name,params.arguments);
    return reply({content:[{type:"text",text:JSON.stringify(result)}]});
  } catch (error) {
    const message=error instanceof SyntaxError || error.code ? "Check your local workspace and Google connection." : error.message;
    return reply({isError:true,content:[{type:"text",text:message}]});
  }
}

if (process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) {
  const root=resolve(process.argv[2]||"seo-workspace");
  for await (const line of createInterface({input:process.stdin,crlfDelay:Infinity})) {
    let response;
    try {response=await dispatch(root,JSON.parse(line));}
    catch {response=failure(null,-32700,"Invalid JSON");}
    if (response) process.stdout.write(JSON.stringify(response)+"\n");
  }
}

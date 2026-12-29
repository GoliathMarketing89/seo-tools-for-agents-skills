import { createCipheriv, createDecipheriv, createHash, randomBytes, randomUUID } from "node:crypto";
import { readFileSync, mkdirSync, renameSync, writeFileSync, realpathSync, rmSync, existsSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { homedir } from "node:os";
import { join } from "node:path";
import { request } from "./google.mjs";
import { belongs } from "./tracking.mjs";

export const scopes = ["analytics.readonly","webmasters.readonly"].map(s=>"https://www.googleapis.com/auth/"+s);
const nonce = () => randomBytes(32).toString("base64url");
const directory = () => join(process.platform==="win32" ? process.env.LOCALAPPDATA || homedir() :
  process.env.XDG_CONFIG_HOME || join(homedir(),".config"),"seo-tools-for-agents");
const grantFile = root => {
  const path = realpathSync(root);
  return join(directory(),createHash("sha256").update(process.platform==="win32"?path.toLowerCase():path).digest("hex")+".grant");
};

// Inject this key from a per-user secret manager on systems without DPAPI.
function grantKey() {
  const key=process.env.STFA_GOOGLE_GRANT_KEY;
  if (!/^[a-f0-9]{64}$/i.test(key||"")) throw Error("Set STFA_GOOGLE_GRANT_KEY through your secret manager before connecting Google. See the setup guide.");
  return Buffer.from(key,"hex");
}

export function sealedGrant(value,file,decode=false) {
  const key=grantKey();
  if (decode) {
    if (!value.startsWith("stfa1.")) throw Error("Legacy grant. Reconnect Google.");
    const bytes=Buffer.from(value.slice(6),"base64");
    if (bytes.length<29) throw Error("Invalid grant.");
    const cipher=createDecipheriv("aes-256-gcm",key,bytes.subarray(0,12));
    cipher.setAAD(Buffer.from(file));
    cipher.setAuthTag(bytes.subarray(12,28));
    return Buffer.concat([cipher.update(bytes.subarray(28)),cipher.final()]).toString("utf8");
  }
  const iv=randomBytes(12);
  const cipher=createCipheriv("aes-256-gcm",key,iv);
  cipher.setAAD(Buffer.from(file));
  const body=Buffer.concat([cipher.update(value,"utf8"),cipher.final()]);
  return "stfa1."+Buffer.concat([iv,cipher.getAuthTag(),body]).toString("base64");
}

// Windows DPAPI under the signed-in account. Never place secrets on a command line.
function protect(value,file,decode=false) {
  if (process.platform!=="win32") return sealedGrant(value,file,decode);
  const script = `$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.Security
$inputText=[Console]::In.ReadToEnd()
$bytes=[Convert]::FromBase64String($inputText)
$result=[Security.Cryptography.ProtectedData]::${decode?"Unprotect":"Protect"}($bytes,$null,[Security.Cryptography.DataProtectionScope]::CurrentUser)
[Console]::Write([Convert]::ToBase64String($result))`;
  const exe=join(process.env.SystemRoot,"System32","WindowsPowerShell","v1.0","powershell.exe");
  const output=execFileSync(exe,["-NoProfile","-NonInteractive","-Command",script],{
    input:decode?value:Buffer.from(value).toString("base64"),encoding:"utf8",windowsHide:true,timeout:15000,stdio:["pipe","pipe","ignore"]
  });
  return decode?Buffer.from(output,"base64").toString("utf8"):output;
}

export function credentialStore(root) {
  const file=grantFile(root);
  return {
    exists:()=>existsSync(file),
    get() {
      try { return JSON.parse(protect(readFileSync(file,"utf8"),file,true)); }
      catch { throw Error("Google sign-in unavailable for this workspace. Reconnect under Connections."); }
    },
    put(data) {
      mkdirSync(directory(),{recursive:true,mode:0o700});
      const tmp=file+"."+randomUUID();
      try {
        writeFileSync(tmp,protect(JSON.stringify(data),file),{mode:0o600,flag:"wx"});
        renameSync(tmp,file);
      } finally { rmSync(tmp,{force:true}); }
    },
    remove() { rmSync(file,{force:true}); },
  };
}

function desktop(input) {
  const {client_id,client_secret}=input?.installed || {};
  if (typeof client_id!=="string" || !/^[\w.-]+\.apps\.googleusercontent\.com$/.test(client_id) ||
    (client_secret!==undefined && (typeof client_secret!=="string" || !client_secret)))
    throw Error("Choose the Desktop app JSON downloaded from Google Cloud.");
  return {client_id,...(client_secret && {client_secret})};
}

function appClient() {
  const file=process.env.STFA_GOOGLE_CLIENT_FILE || join(directory(),"desktop-client.json");
  if (!existsSync(file)) return null;
  try { return desktop(JSON.parse(readFileSync(file,"utf8"))); }
  catch { throw Error("Check the configured Google Desktop app JSON."); }
}

function checkScopes(scope) {
  const granted = new Set(typeof scope==="string"?scope.split(/\s+/):[]);
  if (granted.size!==scopes.length || scopes.some(s=>!granted.has(s)))
    throw Error("Google must grant exactly the two read-only permissions. Check Analytics and Search Console access.");
}

async function exchange(fields) {
  let data;
  try {
    data=await request("https://oauth2.googleapis.com/token",new URLSearchParams(fields));
  } catch { throw Error("Google sign-in failed or expired. Reconnect Google and check the desktop app."); }
  if (typeof data.access_token!=="string" || !data.access_token) throw Error("Google did not return access.");
  if (data.scope!=null || fields.grant_type==="authorization_code") checkScopes(data.scope);
  return data;
}

export async function workspaceToken(site,store) {
  const grant=store.get();
  if (site.googleAuth!=="google-mcp" || grant.page!==site.page ||
      grant.ga4Property!==site.ga4Property || grant.searchConsoleProperty!==site.searchConsoleProperty ||
      !belongs(site.page,site) || !/^\d+$/.test(site.ga4Property) || !grant.refresh_token)
    throw Error("This project does not match the approved Google properties. Reconnect in Connections.");
  return (await exchange({...grant.client,grant_type:"refresh_token",refresh_token:grant.refresh_token})).access_token;
}

async function discover(page,token) {
  const gsc = await request("https://www.googleapis.com/webmasters/v3/sites",undefined,token);
  const search=(gsc.siteEntry||[]).filter(s=>s.permissionLevel!=="siteUnverifiedUser" &&
    belongs(page,{searchConsoleProperty:s.siteUrl})).map(s=>s.siteUrl);
  const properties=new Map();
  let cursor;
  do {
    const query=new URLSearchParams({pageSize:"200"});
    if (cursor) query.set("pageToken",cursor);
    const data=await request("https://analyticsadmin.googleapis.com/v1beta/accountSummaries?"+query,undefined,token);
    for (const account of data.accountSummaries||[]) {
      for (const property of account.propertySummaries||[]) {
        const id=/^properties\/(\d+)$/.exec(property.property)?.[1];
        if (id) properties.set(id,{id,label:[account.displayName,property.displayName,id].filter(Boolean).join(" / ")});
      }
    }
    cursor=data.nextPageToken;
  } while(cursor);
  if (!search.length) throw Error("No verified Search Console property covers this page. Check your Google account.");
  if (!properties.size) throw Error("No GA4 properties found. Check your Google account and Analytics access.");
  return {search,analytics:[...properties.values()]};
}

export function googleConnection(root, origin, store=credentialStore(root)) {
  let pending;
  let expiry;
  function clearPending() {
    clearTimeout(expiry);
    pending=undefined;
  }
  const redirect=origin+"/oauth2callback";
  const valid = browser=>pending && pending.browser===browser && Date.now()<pending.expires;
  return {
    status(browser) {
      let configured=false;
      try { configured=!!appClient(); } catch {}
      return {configured,linked:store.exists(),choices:valid(browser)?pending.choices:undefined};
    },
    start(page, json) {
      if (process.platform!=="win32") grantKey();
      const client=json?desktop(json):appClient() || (store.exists()?store.get().client:null);
      if (!client) throw Error("Set up a Google Desktop app before continuing.");
      const browser=nonce(),state=nonce(),verifier=nonce();
      clearPending();
      pending={page,browser,state,client,verifier,expires:Date.now()+600000};
      expiry=setTimeout(clearPending,600000);
      expiry.unref();
      const query=new URLSearchParams({client_id:client.client_id,redirect_uri:redirect,response_type:"code",
        state,scope:scopes.join(" "),access_type:"offline",prompt:"consent select_account",
        code_challenge_method:"S256",code_challenge:createHash("sha256").update(verifier).digest("base64url")});
      return {browser,url:"https://accounts.google.com/o/oauth2/v2/auth?"+query};
    },
    async callback(browser,params) {
      if (!valid(browser) || !pending.state || params.get("state")!==pending.state)
        throw Error("This sign-in expired or belongs to another session. Start again.");
      const session=pending;
      delete session.state;
      if (params.has("error") || !params.get("code")) throw Error("Google sign-in was cancelled. Your previous settings are unchanged.");
      const data=await exchange({...session.client,grant_type:"authorization_code",code:params.get("code"),
        redirect_uri:redirect,code_verifier:session.verifier});
      if (!data.refresh_token) throw Error("Google did not grant offline access. Reconnect to continue.");
      const choices=await discover(session.page,data.access_token);
      if (pending!==session || !valid(browser)) throw Error("This sign-in expired. Start again.");
      session.choices=choices;
      session.refresh_token=data.refresh_token;
      session.ticket=nonce();
      session.choices.ticket=session.ticket;
    },
    async select(browser,input,site,verifyAndSave) {
      if (!valid(browser) || !pending.choices || input.ticket!==pending.ticket || pending.page!==site.page)
        throw Error("Sign in again to choose properties.");
      const {searchConsoleProperty,ga4Property,reportDays}=input;
      if (!pending.choices.search.includes(searchConsoleProperty) ||
          !pending.choices.analytics.some(p=>p.id===ga4Property) || ![7,28,90].includes(reportDays))
        throw Error("Choose the two listed properties and a reporting period.");
      const next={...site,googleAuth:"google-mcp",searchConsoleProperty,ga4Property,reportDays};
      const grant={page:site.page,client:pending.client,refresh_token:pending.refresh_token,searchConsoleProperty,ga4Property};
      await verifyAndSave(next,grant,store);
      clearPending();
    },
    cancel(browser) { if (valid(browser)) clearPending(); },
    async disconnect(revoke=false) {
      clearPending();
      if (revoke) {
        const token=store.get().refresh_token;
        if (!token) throw Error("Manage access in your Google Account.");
        try {
          const response=await fetch("https://oauth2.googleapis.com/revoke",{
            method:"POST",body:new URLSearchParams({token}),redirect:"error",signal:AbortSignal.timeout(15000)
          });
          if (!response.ok) throw Error();
        } catch {
          throw Error("Google did not confirm revocation. Retry or remove access in your Google Account, then disconnect locally.");
        }
      }
      store.remove();
    },
  };
}

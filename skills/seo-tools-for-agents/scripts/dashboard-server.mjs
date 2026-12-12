import { createHash } from "node:crypto";
import { createServer } from "node:http";
import { execFile } from "node:child_process";
import { isAbsolute, resolve } from "node:path";
import { promisify } from "node:util";

const execute = promisify(execFile);
export function dashboardAddress(folder) {
  const path = resolve(folder);
  const id = createHash("sha256").update(process.platform === "win32" ? path.toLowerCase() : path).digest("hex");
  const port = 18000 + parseInt(id.slice(0, 4), 16) % 24000;
  return "http://127.0.0.1:" + port + "/" + id.slice(0, 16) + "/";
}

async function uploadedReport(req,limit=65536) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > limit) throw Error("Request too large. Use the local import command for larger reports.");
    chunks.push(chunk);
  }
  try { return JSON.parse(Buffer.concat(chunks).toString("utf8")); }
  catch { throw Error("Choose a valid JSON report from your agent."); }
}

export async function serveDashboard(folder, args, actions) {
  const address = new URL(dashboardAddress(folder));
  const [flag, executable, ...parameters] = args;
  if (args.length && (flag !== "--connector" || !executable || !isAbsolute(executable)))
    throw Error("Use --connector followed by the absolute executable path and its fixed local arguments.");
  const getMode = () => executable ? "connector" : actions.mode();
  let updating = false;
  const server = createServer(async (req, res) => {
    res.setHeader("Cache-Control","no-store");
    res.setHeader("X-Content-Type-Options","nosniff");
    res.setHeader("Content-Security-Policy","default-src 'none'; img-src data:; style-src 'unsafe-inline'; script-src 'unsafe-inline'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'");
    const send = (code, text, type = "text/plain") => {
      res.writeHead(code, {"Content-Type":type + "; charset=utf-8"});
      res.end(text);
    };
    if (req.headers.host !== address.host) return send(403,"Use the printed local dashboard address.");
    try {
      const mode = getMode();
      if (req.method === "GET" && req.url === address.pathname) return send(200,actions.html(mode),"text/html");
      const route = address.pathname + (mode === "import" ? "import" : "refresh");
      const scheduling = req.url === address.pathname + "schedule" && typeof actions.schedule === "function";
      const saving = req.url === address.pathname + "outcome" && typeof actions.outcome === "function";
      const tracking = req.url === address.pathname + "tracking" && typeof actions.tracking === "function";
      if ((!tracking && !saving && !scheduling && req.url !== route) || req.method !== "POST") return send(404,"Unknown workspace action.");
      const expected = tracking ? "tracking" : saving ? "outcome" : scheduling ? "schedule" : "analytics";
      if (req.headers.origin !== address.origin || req.headers["x-workspace-action"] !== expected)
        return send(403,"Refresh from the open local dashboard.");
      if (updating) return send(409,"A refresh is already running. Try again when it finishes.");
      updating = true;
      try {
        if (tracking) await actions.tracking(await uploadedReport(req));
        else if (saving) await actions.outcome(await uploadedReport(req));
        else if (scheduling) await actions.schedule(await uploadedReport(req));
        else if (mode === "import") actions.save(await uploadedReport(req,8*1024*1024));
        else if (mode === "connector") {
          try { await execute(executable,parameters,{cwd:folder,windowsHide:true,timeout:150000}); }
          catch { throw Error("The local connector failed. Check its Google access and try again."); }
        } else await actions.refresh();
        send(200,actions.html(mode),"text/html");
      } finally { updating = false; }
    } catch (error) { send(400,error.message); }
  });
  await new Promise((done,fail) => {
    server.once("error",fail);
    server.listen(Number(address.port),"127.0.0.1",done);
  });
  console.log(address.href);
  return server;
}

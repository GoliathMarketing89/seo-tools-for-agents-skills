import { spawn } from "node:child_process";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";

// Speak the same stdio protocol as the installed project agent.
// This extra process keeps OAuth credentials out of the dashboard report payload.
export function mcpReport(root) {
  return new Promise((resolve,reject)=>{
    const file=fileURLToPath(new URL("./google-mcp.mjs",import.meta.url));
    const child=spawn(process.execPath,[file,root],{windowsHide:true,stdio:["pipe","pipe","ignore"]});
    const timer=setTimeout(()=>finish(Error("Google reporting timed out. Try refreshing again.")),180000);
    let done=false;
    function finish(err,value) {
      if (done) return;
      done=true;
      clearTimeout(timer);
      child.kill();
      if(err) reject(err); else resolve(value);
    }
    function send(method,params,id) {
      child.stdin.write(JSON.stringify({jsonrpc:"2.0",method,params,id})+"\n");
    }
    const failed=()=>finish(Error("The local Google MCP server stopped. Check your installation."));
    child.once("error",failed);
    child.once("close",failed);
    child.stdin.on("error",failed);
    createInterface({input:child.stdout,crlfDelay:Infinity}).on("line",line=>{
      try {
        const response=JSON.parse(line);
        if (response.error) return failed();
        if (response.id===1 && response.result?.capabilities?.tools) {
          send("notifications/initialized",{});
          send("tools/call",{name:"seo_google_report",arguments:{}},2);
        } else if (response.id===2) {
          const message=response.result.content[0].text;
          if (response.result.isError) return finish(Error(message));
          finish(null,JSON.parse(message));
        }
      } catch { failed(); }
    });
    send("initialize",{protocolVersion:"2025-11-25",capabilities:{},clientInfo:{name:"stfa-dashboard",version:"1.14.0"}},1);
  });
}

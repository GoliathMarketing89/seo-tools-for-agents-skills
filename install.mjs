// Run from the GitHub clone. No package install, shell commands or credentials needed.
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync, lstatSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { createHash } from "node:crypto";

// Only replace known unmodified files. Check every destination before updating.
const v114={
  "google-mcp.mjs":"88e2a854f6bb8e893e66a3cdc1573311a63360239285bc8034961eaed0bc3300",
  "google-client.mjs":"6575b742dea55104c0b3a3de1c1a591c3100b2d0fef048a60bf9b979f9d8c21b",
  "google.mjs":"6c7b70a97ec0e77bceac8b31b63782865c330c8fd4d1eac05c81d5f5f051b7aa",
  "google-access.mjs":"eb377b84c1d10508984a62fe21de6b09ca9d78ed18c7096b820e6648a1f31ec8",
  "dashboard.mjs":"7f0c800dde1777d9c76ff5dd8e5c7938b9907ceef16a434f0a853473deb19c99",
  "dashboard-server.mjs":"48cbc3de487594181e8bc27108233229afd7cd3b8309541702737d1a4a134911",
  "dashboard-client.js":"468795d57dbac65c6e53a7249ba1971d42dbeeef82891174b7fef2d623b9ac9d",
  "dashboard.css":"3878afe034368a0c4deec42a73f12b6cd179558ccf84dbbbdf6e5bc60f1a0a2d",
  "workspace.mjs":"d63ac9d060ac7cefcb56b2533a118541786f8cb5ef70e8c86e822ae6f1083d0a",
  "tracking.mjs":"5446920e8d398cb4b217666fcd156f8d4b8ecc4846779d9f3e117b6fe23466f5"
};
const previous={
  "seo-performance-report/SKILL.md": "498fbe34f94d33a6fcd55deca9cd1ec1806afb7b5049e09e9b8841788c4f1abf",
  "seo-tools-for-agents/LOCAL-SETUP.md": "0288a054e9f69921a9eb12a41c928ad85444efca6fa52c3a70f6ae452cb3d4b4",
  "seo-tools-for-agents/SKILL.md": "addcddeacaa1127b9935021c9a2333813366a693eeab62b6a9a9c002d1168217",
  "seo-tools-for-agents/scripts/dashboard-client.js": "099bc57e08ca4cf3193161efd399b9e6283de5aa81ba6b39c335a8e8752e6c49",
  "seo-tools-for-agents/scripts/dashboard-server.mjs": "76a852b1adf8c3f9d8b161823e0280aae6933d62cccb08fbd05da1eb0a674884",
  "seo-tools-for-agents/scripts/dashboard.css": "80dc3ca32f285660742602f52f0cba12a3bd99825850772bfaea0bede459f1c2",
  "seo-tools-for-agents/scripts/dashboard.mjs": "a0856e27230e806259a7e40303439901a12a4ff63d855e54eea87a51d13b4233",
  "seo-tools-for-agents/scripts/google.mjs": "acaedbf03b5f96631986dea892ca6331b29287e726b16c8cb1021b5b610ac6af",
  "seo-tools-for-agents/scripts/workspace.mjs": "fea04af083d67eab7d5c73d863cbea77cb55af13a5d0d4377d7e47209225b3a8"
};
const digest=file=>createHash("sha256").update(readFileSync(file,"utf8").replaceAll("\r\n","\n")).digest("hex");
function upgrade(source,target) {
  const pending=[];
  for (const folder of ["seo-tools-for-agents","seo-performance-report"]) {
    for (const name of readdirSync(join(source,folder),{recursive:true})) {
      const path=join(folder,name);
      const from=join(source,path), to=join(target,path);
      if (existsSync(to) && lstatSync(to).isSymbolicLink()) throw Error("Resolve linked installation paths before upgrading.");
      if (!lstatSync(from).isFile() || name.endsWith(".webp")) continue;
      if (existsSync(to)) {
        const hash=digest(to);
        if (hash===digest(from)) continue;
        const key=path.replaceAll("\\","/");
        const clean114=key.startsWith("seo-tools-for-agents/scripts/") && hash===v114[key.slice("seo-tools-for-agents/scripts/".length)];
        if (!clean114 && hash!==previous[key]) throw Error("Local changes detected in "+path+". Preserved. Merge or back up your custom version before upgrading.");
      }
      pending.push({from,to});
    }
  }
  for (const {from,to} of pending) cpSync(from,to);
}

// Project-local entries only. Avoid clobbering other servers or local customizations.
function configure(project,workspace,target) {
  const command=process.execPath;
  const args=[join(target,"seo-tools-for-agents","scripts","google-mcp.mjs"),workspace];
  const server={command,args};
  const codex=resolve(project,".codex","config.toml");
  const json=resolve(project,".mcp.json");
  const toml='[mcp_servers.stfa-google]\ncommand = '+JSON.stringify(command)+'\nargs = '+JSON.stringify(args)+'\ntool_timeout_sec = 180\n';
  for (const file of [codex,json]) {
    try {
      if (existsSync(file) && lstatSync(file).isSymbolicLink()) throw Error("Linked configuration");
      const content=existsSync(file)?readFileSync(file,"utf8"):"";
      if (file===codex) {
        if (content.includes("stfa-google")) {
          if (!content.replaceAll("\r\n","\n").includes(toml)) throw Error("Existing stfa-google entry");
          continue;
        }
        mkdirSync(resolve(project,".codex"),{recursive:true});
        writeFileSync(file,(content.trim()?"\n":"")+toml,{flag:"a",mode:0o600});
      } else {
        const parsed=content?JSON.parse(content):{};
        if (!parsed || Array.isArray(parsed) || typeof parsed!=="object") throw Error("Invalid MCP config");
        parsed.mcpServers??={};
        if (Array.isArray(parsed.mcpServers) || typeof parsed.mcpServers!=="object") throw Error("Invalid MCP servers");
        if (Object.hasOwn(parsed.mcpServers,"stfa-google")) {
          if (JSON.stringify(parsed.mcpServers["stfa-google"])!==JSON.stringify(server)) throw Error("Existing stfa-google entry");
          continue;
        }
        parsed.mcpServers["stfa-google"]=server;
        writeFileSync(file,JSON.stringify(parsed,null,2)+"\n",{mode:0o600});
      }
    } catch {
      console.warn("Could not automatically register stfa-google in "+file+". Check the existing configuration. Add this server manually:\n"+
        (file===codex?toml:JSON.stringify({mcpServers:{"stfa-google":server}})));
    }
  }
}

try {
  const [project, page, goal] = process.argv.slice(2);
  if (!project || !page || !goal?.trim()) throw Error('Usage: node install.mjs PROJECT https://example.com/ "Business goal"');
  const url = new URL(page);
  if (!["http:", "https:"].includes(url.protocol) || url.username || url.password)
    throw Error("Enter a public page URL without credentials.");
  url.hash = "";
  const workspace = resolve(project, "seo-workspace");
  const target = resolve(project, ".agents", "skills");
  const source = fileURLToPath(new URL("./skills/", import.meta.url));
  const skills = readdirSync(source, {withFileTypes:true}).filter(e=>e.isDirectory()).map(e=>e.name);
  const script = join(target, "seo-tools-for-agents", "scripts", "workspace.mjs");
  if (existsSync(workspace) && readdirSync(workspace).length) {
    const site = join(workspace, "site.json");
    if (!existsSync(site) || JSON.parse(readFileSync(site,"utf8")).page !== url.href)
      throw Error("Choose another project folder. Its seo-workspace is already in use.");
  }
  const installed = skills.filter(name=>existsSync(join(target,name)));
  if (installed.length) {
    if (installed.length !== skills.length || !existsSync(script))
      throw Error("Existing skills detected. Use a fresh folder or follow LOCAL-SETUP.md to reuse the existing installation.");
    upgrade(source,target);
  } else {
    mkdirSync(target,{recursive:true});
    for (const name of skills) cpSync(join(source,name),join(target,name),{recursive:true,force:false,errorOnExist:true});
  }
  configure(project,workspace,target);
  console.log("Open Connections in the dashboard and choose Connect Google. Reopen the trusted project in your agent and enable stfa-google.");
  console.log("Reopen from the client directory with node .agents/skills/seo-tools-for-agents/scripts/workspace.mjs serve seo-workspace");
  process.argv = [process.execPath, script, "setup", workspace, url.href, goal];
  await import("./skills/seo-tools-for-agents/scripts/workspace.mjs");
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}

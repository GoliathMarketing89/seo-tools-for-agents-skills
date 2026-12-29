// Run from the GitHub clone. No package install, shell commands or credentials needed.
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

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
    console.log("Reusing installed skills. No files in .agents will be replaced.");
  } else {
    mkdirSync(target,{recursive:true});
    for (const name of skills) cpSync(join(source,name),join(target,name),{recursive:true,force:false,errorOnExist:true});
  }
  // Use the trusted clone for setup even if the target has a different version.
  console.log("Reopen from the client directory with node .agents/skills/seo-tools-for-agents/scripts/workspace.mjs serve seo-workspace");
  process.argv = [process.execPath, script, "setup", workspace, url.href, goal];
  await import("./skills/seo-tools-for-agents/scripts/workspace.mjs");
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}

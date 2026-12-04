import assert from "node:assert/strict";
import { readFile, readdir, stat } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const read = (path) => readFile(resolve(root, path), "utf8");
const json = async (path) => JSON.parse(await read(path));
const skills = async () => (await readdir(resolve(root, "skills"), { withFileTypes: true }))
  .filter((entry) => entry.isDirectory()).map((entry) => entry.name).sort();

test("the release catalog covers all discoverable skills", async () => {
  const catalog = await json("catalog.json");
  const names = await skills();
  assert.equal(catalog.version, (await json("plugin.json")).version);
  assert.equal(catalog.version, (await json("package.json")).version);
  assert.deepEqual(catalog.skills.map(({ id }) => id).sort(), names);
  for (const { id, title, workflow } of catalog.skills) {
    assert.match(id, /^[a-z0-9]+(?:-[a-z0-9]+)*$/);
    assert.ok(title.trim());
    assert.equal(new URL(workflow).origin, "https://seotoolsforagents.com");
  }
});

test("packaged skills have valid headers and reachable local references", async () => {
  for (const name of await skills()) {
    const path = resolve(root, "skills", name, "SKILL.md");
    const body = await readFile(path, "utf8");
    assert.ok(Buffer.byteLength(body) <= 1024 * 1024, name);
    const header = /^---\r?\nname: ([a-z0-9-]+)\r?\ndescription: ([^\r\n]+)\r?\n---\r?\n/.exec(body);
    assert.equal(header?.[1], name);
    assert.ok(header[2].trim().length > 0 && header[2].length <= 1024);
    assert.doesNotMatch(header[2], /:\s|(?:^|\s)#/);
    for (const [, target] of body.matchAll(/\]\(([^)\s]+)\)/g)) {
      if (target.startsWith("https://") || target.startsWith("#")) continue;
      const linkedPath = resolve(dirname(path), target.split("#")[0]);
      const linked = await stat(linkedPath);
      assert.ok(linked.isFile(), name + " reference " + target);
    }
  }
});

test("the Codex package carries only the public workflow directory connection", async () => {
  const config = await json("mcp.json");
  const plugin = await json("plugin.json");
  const marketplace = await json(".agents/plugins/marketplace.json");
  const [entry] = marketplace.plugins;
  assert.equal(entry.name, plugin.name);
  assert.equal(resolve(root, entry.source.path), resolve(root));
  assert.equal(plugin.$schema, "https://agent-plugins.org/schemas/1.0.0/plugin.schema.json");
  assert.ok(plugin.extensions["com.openai"].interface.shortDescription.length <= 30);
  assert.deepEqual(config.mcpServers, {
    "seo-tools-for-agents": {
      type: "streamable-http",
      url: "https://seotoolsforagents.com/mcp",
    },
  });
});

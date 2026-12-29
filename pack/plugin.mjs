import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { Resvg } from "@resvg/resvg-js";
import { load } from "js-yaml";
import { getPath7za } from "app-builder-lib/out/toolsets/7zip.js";

const pack = dirname(fileURLToPath(import.meta.url));
const root = join(pack, "..");
const source = join(root, "plugin", "oliva");
const dest = join(pack, "release", "chatgpt");
mkdirSync(dest, { recursive: true });
const temp = mkdtempSync(join(dest, "stage-"));
const stage = join(temp, "oliva");
const extracted = join(temp, "inspect");
const zip = join(temp, "oliva.zip");
const archive = await getPath7za();
const read = (name) => readFileSync(join(source, name));
const files = {
  "plugin.json": read("plugin.json"),
  "mcp.json": read("mcp.json"),
  "skills/oliva-notes/SKILL.md": read("workflow.txt"),
  "assets/oliva.png": new Resvg(readFileSync(join(pack, "oliva.svg")))
    .render()
    .asPng(),
  "server/mcp.cjs": readFileSync(join(root, "desktop", "mcp.cjs")),
};
try {
  for (const [name, data] of Object.entries(files)) {
    const file = join(stage, name);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, data);
  }
  execFileSync(
    archive,
    ["a", "-tzip", "-mtc=off", "-mtm=off", zip, ...Object.keys(files)],
    { cwd: stage },
  );
  execFileSync(archive, ["x", zip, "-o" + extracted]);
  const names = readdirSync(extracted, {
    recursive: true,
    withFileTypes: true,
  }).filter((entry) => !entry.isDirectory());
  assert.equal(names.length, Object.keys(files).length);
  for (const [name, data] of Object.entries(files))
    assert.deepEqual(readFileSync(join(extracted, name)), data);
  const manifest = JSON.parse(files["plugin.json"]);
  const skill = load(
    files["skills/oliva-notes/SKILL.md"].toString().split("---")[1],
  );
  assert.equal(skill.name, "oliva-notes");
  assert.ok(skill.description);
  const mcp = JSON.parse(files["mcp.json"]);
  const meta = manifest.extensions["com.openai"];
  assert.equal(
    manifest.$schema,
    "https://agent-plugins.org/schemas/1.0.0/plugin.schema.json",
  );
  assert.equal(
    mcp.$schema,
    "https://agent-plugins.org/schemas/1.0.0/mcp.schema.json",
  );
  assert.deepEqual(mcp.mcpServers, {
    oliva: {
      type: "stdio",
      command: "node",
      args: ["${PLUGIN_ROOT}/server/mcp.cjs", "--chatgpt"],
      cwd: "${PLUGIN_ROOT}",
    },
  });
  assert.equal(meta.interface.category, "Productivity");
  assert.ok(meta.interface.shortDescription.length <= 30);
  assert.equal(meta.review.test_cases.positive.length, 5);
  assert.equal(meta.review.test_cases.negative.length, 3);
  for (const field of ["logo", "composerIcon"])
    assert.equal(meta.interface[field], "./assets/oliva.png");
  const png = files["assets/oliva.png"];
  assert.equal(png.readUInt32BE(16), 256);
  assert.equal(png.readUInt32BE(20), 256);
  if (process.argv.includes("--test")) {
    const { exercise } = await import("../test/chatgpt-plugin.mjs");
    await exercise(extracted);
  }
  const kit = join(temp, "kit");
  const kitZip = join(temp, "kit.zip");
  const extra = {
    ".agents/plugins/marketplace.json": read("../marketplace.json"),
    "Autorizar-Oliva.ps1": read("../Autorizar-Oliva.ps1"),
    "LEIA-ME.txt": read("../LEIA-ME.txt"),
  };
  const entry = JSON.parse(extra[".agents/plugins/marketplace.json"])
    .plugins[0];
  assert.equal(entry.source.path, "./plugins/" + manifest.name);
  for (const [name, bytes] of Object.entries(extra)) {
    mkdirSync(dirname(join(kit, name)), { recursive: true });
    writeFileSync(join(kit, name), bytes);
  }
  execFileSync(archive, ["x", zip, "-o" + join(kit, "plugins", "oliva")]);
  execFileSync(
    archive,
    [
      "a",
      "-tzip",
      "-mtc=off",
      "-mtm=off",
      kitZip,
      "plugins",
      ...Object.keys(extra),
    ],
    { cwd: kit },
  );
  const check = join(temp, "check-kit");
  execFileSync(archive, ["x", kitZip, "-o" + check]);
  for (const [name, bytes] of Object.entries(extra))
    assert.deepEqual(readFileSync(join(check, name)), bytes);
  for (const [name, bytes] of Object.entries(files))
    assert.deepEqual(readFileSync(join(check, entry.source.path, name)), bytes);
  for (const [file, label] of [
    [zip, "oliva"],
    [kitZip, "oliva-desktop-kit"],
  ]) {
    const bytes = readFileSync(file);
    const filename = label + "-" + manifest.version + ".zip";
    writeFileSync(join(dest, filename), bytes);
    writeFileSync(
      join(dest, filename + ".sha256"),
      createHash("sha256").update(bytes).digest("hex") + "  " + filename + "\n",
    );
    console.log(join(dest, filename));
  }
} finally {
  rmSync(temp, { recursive: true, force: true });
}

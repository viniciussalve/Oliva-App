"use strict";
const fs = require("node:fs");
const path = require("node:path");
const { randomUUID, createHash } = require("node:crypto");

const base = "./.codex/plugins/oliva-local/";
function fingerprint(files) {
  const hash = createHash("sha256");
  for (const name of Object.keys(files).sort()) {
    hash.update(name + "\0" + files[name].length + "\0").update(files[name]);
  }
  return hash.digest("hex");
}

function registerPlugin({ home, command, bundle }) {
  const dir = path.join(home, ".agents", "plugins");
  const file = path.join(dir, "marketplace.json");
  const conflict = { error: "conflict" };
  try {
    const template = JSON.parse(fs.readFileSync(bundle, "utf8"));
    const entry = template.catalog.plugins[0];
    const existing = fs.lstatSync(file, { throwIfNoEntry: false });
    if (existing && !existing.isFile()) return conflict;
    const before = existing ? fs.readFileSync(file, "utf8") : null;
    const catalog =
      before === null
        ? template.catalog
        : JSON.parse(before.replace(/^\uFEFF/, ""));
    if (
      typeof catalog?.name !== "string" ||
      !catalog.name.trim() ||
      !Array.isArray(catalog.plugins) ||
      catalog.plugins.some((p) => typeof p?.name !== "string")
    )
      return { error: "catalog" };
    const label = catalog.interface?.displayName || catalog.name;
    if (typeof label !== "string") return { error: "catalog" };
    const matches =
      before === null
        ? []
        : catalog.plugins.filter((p) => p.name.toLowerCase() === "oliva");
    const prev = matches[0];
    const oldPath = prev?.source?.path;
    if (
      prev &&
      (matches.length > 1 ||
        prev.source?.source !== "local" ||
        typeof oldPath !== "string" ||
        !oldPath.startsWith(base) ||
        !/^[a-f0-9]{64}\/oliva$/.test(oldPath.slice(base.length)))
    )
      return conflict;
    const files = Object.fromEntries(
      Object.entries(template.files).map(([name, encoded]) => [
        name,
        Buffer.from(encoded, "base64"),
      ]),
    );
    const config = JSON.parse(files["mcp.json"]);
    config.mcpServers.oliva.command = command;
    files["mcp.json"] = Buffer.from(JSON.stringify(config, null, 2) + "\n");
    const source = base + fingerprint(files) + "/oliva";
    const folder = path.join(home, source);
    if (fs.existsSync(folder)) {
      for (const [name, data] of Object.entries(files)) {
        const target = path.join(folder, name);
        if (
          !fs.lstatSync(target, { throwIfNoEntry: false })?.isFile() ||
          !fs.readFileSync(target).equals(data)
        )
          return conflict;
      }
      if (oldPath === source) return { label };
    } else {
      const parent = path.dirname(folder);
      fs.mkdirSync(parent, { recursive: true });
      const stage = fs.mkdtempSync(path.join(parent, "stage-"));
      try {
        for (const [name, data] of Object.entries(files)) {
          const target = path.join(stage, name);
          fs.mkdirSync(path.dirname(target), { recursive: true });
          fs.writeFileSync(target, data, { flag: "wx" });
        }
        fs.renameSync(stage, folder);
      } finally {
        fs.rmSync(stage, { force: true, recursive: true });
      }
    }
    if (prev) prev.source.path = source;
    else {
      entry.source.path = source;
      if (before !== null) catalog.plugins.push(entry);
    }
    fs.mkdirSync(dir, { recursive: true });
    const temp = file + "." + randomUUID();
    try {
      fs.writeFileSync(temp, JSON.stringify(catalog, null, 2) + "\n", {
        flag: "wx",
        flush: true,
        mode: 0o600,
      });
      if (before === null) fs.linkSync(temp, file);
      else {
        if (fs.readFileSync(file, "utf8") !== before) return conflict;
        fs.renameSync(temp, file);
      }
    } finally {
      fs.rmSync(temp, { force: true });
    }
    return { label };
  } catch (error) {
    return { error: error instanceof SyntaxError ? "catalog" : "write" };
  }
}
module.exports = { registerPlugin };

"use strict";
const fs = require("node:fs/promises");
const path = require("node:path");
const os = require("node:os");
const { execFile } = require("node:child_process");
const { promisify } = require("node:util");
const run = promisify(execFile);
const { hash, protect: protectToken } = require("./mcp.cjs");

async function findCli(runtime) {
  if (process.platform !== "win32") return ["codex"];
  for (const entry of (process.env.PATH || "").split(path.delimiter)) {
    const folder = entry.replace(/^"|"$/g, "");
    if (!path.isAbsolute(folder)) continue;
    const exe = path.join(folder, "codex.exe");
    if (
      await fs.stat(exe).then(
        (s) => s.isFile(),
        () => false,
      )
    )
      return [exe];
    const script = path.join(folder, "node_modules/@openai/codex/bin/codex.js");
    if (
      await fs.stat(script).then(
        (s) => s.isFile(),
        () => false,
      )
    )
      return [await runtime(), script];
  }
  throw Object.assign(Error("Codex CLI"), { code: "ENOENT" });
}

function codexSetup({ broker, dir, bridge, runtime, protect = protectToken }) {
  const credential = (id) => path.join(dir, "codex-" + id + ".bin");
  let busy = false, launcher;
  async function cli(...args) {
    launcher ??= await findCli(runtime);
    const [exe, ...prefix] = launcher;
    const { stdout } = await run(exe, [...prefix, "mcp", ...args], {
      cwd: os.homedir(),
      windowsHide: true,
      timeout: 15000,
    });
    return stdout;
  }
  async function lookup() {
    const servers = JSON.parse(await cli("list", "--json"));
    return servers.find((server) => server.name === "oliva");
  }
  function matches(server, id, command) {
    const args = server.transport?.args;
    return (
      server.transport?.command === command &&
      args?.length === 3 &&
      args[0] === bridge &&
      args[1] === "--codex" &&
      args[2] === credential(id)
    );
  }
  async function removeOwned(id, command, fingerprint) {
    const server = await lookup();
    if (!server) return true;
    if (!matches(server, id, command)) return false;
    if (fingerprint && hash(JSON.stringify(server)) !== fingerprint) return false;
    await cli("remove", "oliva");
    return true;
  }
  async function install() {
    if (busy) return { error: "busy" };
    busy = true;
    try {
      if (
        broker.list().some((c) => c.name.toLowerCase() === "codex") ||
        (await lookup())
      )
        return { error: "existing" };
      const command = await runtime();
      const grant = broker.prepare("Codex");
      const file = credential(grant.id);
      let stage = "storage";
      try {
        await fs.writeFile(file, await protect(grant.token), {
          flag: "wx",
          mode: 0o600,
        });
        stage = "config";
        if (await lookup()) return { error: "existing" };
        await cli("add", "oliva", "--", command, bridge, "--codex", file);
        const saved = await lookup();
        if (!saved || !matches(saved, grant.id, command)) throw Error("Codex");
        grant.commit({ codex: { command, fingerprint: hash(JSON.stringify(saved)) } });
        stage = "done";
        return { id: grant.id };
      } catch {
        if (stage === "config") await removeOwned(grant.id, command).catch(() => {});
        return { error: stage };
      } finally {
        if (stage === "config") await fs.rm(file, { force: true });
      }
    } catch (error) {
      return { error: error.code === "ENOENT" ? "missing" : "config" };
    } finally {
      busy = false;
    }
  }
  async function revoke(id) {
    const managed = broker.revoke(id)?.codex;
    if (!managed) return true;
    try {
      await fs.rm(credential(id), { force: true });
      return await removeOwned(id, managed.command, managed.fingerprint);
    } catch {
      return false;
    }
  }
  return { install, revoke, lookup };
}
module.exports = { codexSetup, findCli };

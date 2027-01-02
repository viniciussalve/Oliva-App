"use strict";
const fs = require("node:fs/promises");
const path = require("node:path");
const os = require("node:os");
const { randomUUID } = require("node:crypto");
const { hash, protect: protectToken } = require("./mcp.cjs");

function cursorSetup({
  broker,
  dir,
  bridge,
  runtime,
  home = os.homedir(),
  protect = protectToken,
}) {
  const configDir = path.join(home, ".cursor");
  const configFile = path.join(configDir, "mcp.json");
  const credential = (id) => path.join(dir, "cursor-" + id + ".bin");
  let busy = false;

  async function readConfig() {
    let raw;
    try {
      raw = await fs.readFile(configFile, "utf8");
    } catch (error) {
      if (error.code === "ENOENT") return { data: { mcpServers: {} }, existed: false };
      throw error;
    }
    const parsed = JSON.parse(raw.replace(/^\uFEFF/, ""));
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed))
      throw Object.assign(Error("Configuração do Cursor inválida."), { code: "INVALID" });
    if (
      parsed.mcpServers !== undefined &&
      (!parsed.mcpServers ||
        typeof parsed.mcpServers !== "object" ||
        Array.isArray(parsed.mcpServers))
    )
      throw Object.assign(Error("mcpServers inválido."), { code: "INVALID" });
    return {
      data: { ...parsed, mcpServers: { ...(parsed.mcpServers || {}) } },
      existed: true,
    };
  }

  async function writeConfig(data) {
    await fs.mkdir(configDir, { recursive: true });
    const temp = configFile + "." + randomUUID() + ".tmp";
    await fs.writeFile(temp, JSON.stringify(data, null, 2) + "\n", {
      flag: "wx",
      mode: 0o600,
    });
    try {
      await fs.rename(temp, configFile);
    } catch (error) {
      await fs.rm(temp, { force: true }).catch(() => {});
      throw error;
    }
  }

  function matches(entry, id, command) {
    const args = entry?.args;
    return (
      entry?.command === command &&
      Array.isArray(args) &&
      args.length === 3 &&
      args[0] === bridge &&
      args[1] === "--cursor" &&
      args[2] === credential(id)
    );
  }

  async function install({ replace = false } = {}) {
    if (busy) return { error: "busy" };
    busy = true;
    let file = null;
    let committed = false;
    try {
      const existingGrant = broker
        .list()
        .find((c) => c.cursor || c.name.toLowerCase() === "cursor");
      const { data } = await readConfig();
      const existingEntry = data.mcpServers.oliva;
      if (!replace && (existingGrant || existingEntry)) {
        return { error: "existing" };
      }
      if (replace && existingGrant) {
        const old = broker.revoke(existingGrant.id)?.cursor;
        if (old) await fs.rm(credential(existingGrant.id), { force: true }).catch(() => {});
      }
      const command = await runtime();
      const grant = broker.prepare("Cursor");
      file = credential(grant.id);
      const encrypted = await protect(grant.token);
      await fs.mkdir(dir, { recursive: true });
      await fs.writeFile(file, encrypted, { flag: "wx", mode: 0o600 });
      const entry = { command, args: [bridge, "--cursor", file] };
      data.mcpServers.oliva = entry;
      await writeConfig(data);
      grant.commit({
        cursor: {
          command,
          fingerprint: hash(JSON.stringify(entry)),
        },
      });
      committed = true;
      return { id: grant.id, file: configFile };
    } catch (error) {
      if (file && !committed) await fs.rm(file, { force: true }).catch(() => {});
      if (error instanceof SyntaxError || error.code === "INVALID")
        return { error: "config" };
      return { error: "storage" };
    } finally {
      busy = false;
    }
  }

  async function revoke(id) {
    const managed = broker.revoke(id)?.cursor;
    if (!managed) return true;
    await fs.rm(credential(id), { force: true }).catch(() => {});
    try {
      const { data, existed } = await readConfig();
      if (!existed || !data.mcpServers.oliva) return true;
      const entry = data.mcpServers.oliva;
      if (
        !matches(entry, id, managed.command) ||
        (managed.fingerprint && hash(JSON.stringify(entry)) !== managed.fingerprint)
      )
        return false;
      delete data.mcpServers.oliva;
      await writeConfig(data);
      return true;
    } catch {
      return false;
    }
  }

  return { install, revoke, configFile };
}

module.exports = { cursorSetup };

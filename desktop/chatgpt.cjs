"use strict";
const fs = require("node:fs");
const path = require("node:path");
const { hash, protect: protectToken } = require("./mcp.cjs");

function chatgptSetup({ broker, localAppData, protect = protectToken }) {
  const file = localAppData && path.join(localAppData, "Oliva", "chatgpt.bin");
  const name = "ChatGPT Desktop";
  let busy = false;
  const exists = () =>
    broker
      .list()
      .some((c) => c.chatgpt || c.name.toLowerCase() === name.toLowerCase());

  function removeOwned(digest) {
    try {
      if (
        !digest ||
        !fs.lstatSync(file).isFile() ||
        hash(fs.readFileSync(file)) !== digest
      )
        return false;
      fs.unlinkSync(file);
      return true;
    } catch (error) {
      return error.code === "ENOENT";
    }
  }
  async function install() {
    if (busy) return { error: "busy" };
    if (!file || !path.isAbsolute(file)) return { error: "storage" };
    if (exists() || fs.existsSync(file)) return { error: "existing" };
    busy = true;
    let created = false;
    try {
      const grant = broker.prepare(name);
      const bytes = await protect(grant.token);
      if (exists()) return { error: "existing" };
      fs.mkdirSync(path.dirname(file), { recursive: true });
      const fd = fs.openSync(file, "wx", 0o600);
      created = true;
      try {
        fs.writeFileSync(fd, bytes);
        fs.fsyncSync(fd);
      } finally {
        fs.closeSync(fd);
      }
      grant.commit({ chatgpt: hash(bytes) });
      return { id: grant.id };
    } catch (error) {
      if (created) {
        try {
          fs.unlinkSync(file);
        } catch {}
      }
      return { error: error.code === "EEXIST" ? "existing" : "storage" };
    } finally {
      busy = false;
    }
  }
  function revoke(id) {
    if (!broker.list().some((c) => c.id === id && c.chatgpt)) return false;
    return removeOwned(broker.revoke(id).chatgpt);
  }
  return { install, revoke };
}
module.exports = { chatgptSetup };

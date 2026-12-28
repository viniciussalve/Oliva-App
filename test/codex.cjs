"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawn } = require("node:child_process");
const { createBroker } = require("../desktop/broker.cjs");
const { lines } = require("../desktop/mcp.cjs");
const { codexSetup } = require("../desktop/codex.cjs");

async function run() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "oliva codex "));
  process.env.CODEX_HOME = dir;
  const file = path.join(dir, "config.toml");
  fs.writeFileSync(file, '[mcp_servers.outro]\ncommand = "outro"\n');
  const broker = createBroker({
    dir,
    request: () => assert.fail("Tarefa inesperada"),
  });
  const bridge = require.resolve("../desktop/mcp.cjs");
  const options = {
    broker,
    dir,
    bridge,
    runtime: async () => process.execPath,
  };
  if (process.platform !== "win32") {
    options.protect = async () => Buffer.from("simulação sem credencial");
  }
  const setup = codexSetup(options);
  let child;
  try {
    const { id } = await setup.install();
    assert.ok(id);
    const config = fs.readFileSync(file, "utf8");
    assert.match(config, /mcp_servers\.outro/);
    assert.match(config, /mcp_servers\.oliva/);
    assert(!config.includes("OLIVA_TOKEN"));
    const server = await setup.lookup();
    assert.equal(server.transport.command, process.execPath);
    assert.equal(server.transport.args[0], bridge);
    assert.equal(broker.list()[0].connected, false);
    assert.equal((await setup.install()).error, "existing");
    assert.equal(broker.list().length, 1);
    assert.equal(fs.readFileSync(file, "utf8"), config);
    if (process.platform === "win32") {
      child = spawn(server.transport.command, server.transport.args, {
        windowsHide: true,
        env: { ...process.env, OLIVA_TOKEN: "" },
      });
      child.stdin.write(
        JSON.stringify({
          jsonrpc: "2.0",
          id: 1,
          method: "initialize",
          params: { protocolVersion: "2025-11-25" },
        }) + "\n",
      );
      assert(JSON.parse((await lines(child.stdout).next()).value).result);
      assert.equal(broker.list()[0].connected, true);
    }
    assert.equal(await setup.revoke(id), true);
    assert.equal(await setup.lookup(), undefined);
    assert.match(fs.readFileSync(file, "utf8"), /mcp_servers\.outro/);
    assert.deepEqual(broker.list(), []);

    const again = await setup.install();
    assert(again.id);
    const edited = fs.readFileSync(file, "utf8").replace(
      "[mcp_servers.oliva]",
      "[mcp_servers.oliva]\nenabled = false",
    );
    assert.match(edited, /enabled = false/);
    fs.writeFileSync(file, edited);
    assert.equal(await setup.revoke(again.id), false);
    assert.equal(fs.readFileSync(file, "utf8"), edited);
    assert.deepEqual(broker.list(), []);
    assert.equal((await setup.install()).error, "existing");
    assert.deepEqual(broker.list(), []);
    fs.writeFileSync(file, '[mcp_servers.outro]\ncommand = "outro"\n');
    const failed = codexSetup({
      ...options,
      protect: async () => {
        throw Error();
      },
    });
    assert.equal((await failed.install()).error, "storage");
    assert.deepEqual(broker.list(), []);
    assert.equal(await setup.lookup(), undefined);
    console.log(
      "OK Codex isolado, cadastro, conflito, revogação e falha de proteção",
    );
  } finally {
    child?.kill();
    await broker.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
}
run().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});

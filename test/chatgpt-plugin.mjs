import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import {
  mkdtempSync,
  existsSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { createBroker } from "../desktop/broker.cjs";
import { lines } from "../desktop/mcp.cjs";
import { chatgptSetup } from "../desktop/chatgpt.cjs";

export async function exercise(root) {
  const dir = mkdtempSync(join(tmpdir(), "oliva plugin "));
  const actions = [];
  const broker = createBroker({
    dir,
    request: async ({ action }) => {
      actions.push(action);
      return action === "start" ? { title: "Estúdio" } : { cancelled: true };
    },
  });
  let token = "unused";
  const file = join(dir, "Oliva", "chatgpt.bin");
  const setup = chatgptSetup({
    broker,
    localAppData: dir,
    protect:
      process.platform === "win32"
        ? undefined
        : async (value) => {
            token = value;
            return Buffer.from("simulated Windows storage");
          },
  });
  const { args } = JSON.parse(readFileSync(join(root, "mcp.json"))).mcpServers
    .oliva;
  const launch = args.map((arg) => arg.replace("${PLUGIN_ROOT}", root));
  let child;
  function open(argv) {
    child = spawn(process.execPath, argv, {
      // On Unix the simulated Windows pipe is relative to the broker's working directory.
      cwd: process.platform === "win32" ? root : process.cwd(),
      env: { ...process.env, LOCALAPPDATA: dir, OLIVA_TOKEN: token },
      stdio: ["pipe", "pipe", "inherit"],
      timeout: 18000,
    });
    const reader = lines(child.stdout);
    let n = 0;
    return async (method, params = {}) => {
      child.stdin.write(
        JSON.stringify({ jsonrpc: "2.0", id: ++n, method, params }) + "\n",
      );
      const raw = (await reader.next()).value;
      assert(raw && !raw.includes(token));
      const reply = JSON.parse(raw);
      assert.equal(reply.id, n);
      assert(!reply.error);
      return reply.result;
    };
  }
  try {
    const cold = open(launch);
    await cold("initialize", { protocolVersion: "2025-11-25" });
    const { tools } = await cold("tools/list");
    assert.equal(tools.length, 7);
    for (const tool of tools)
      for (const hint of ["readOnlyHint", "destructiveHint", "openWorldHint"])
        assert.equal(typeof tool.annotations[hint], "boolean");
    assert.equal((await cold("tools/call", { name: "start" })).isError, true);
    assert.deepEqual(actions, []);
    child.kill();
    const failure = chatgptSetup({
      broker,
      localAppData: dir,
      protect: async () => {
        throw Error("DPAPI");
      },
    });
    assert.equal((await failure.install()).error, "storage");
    assert.deepEqual(broker.list(), []);
    const first = setup.install();
    assert.equal((await setup.install()).error, "busy");
    const { id } = await first;
    assert.ok(id);
    assert.equal((await setup.install()).error, "existing");
    assert.deepEqual(broker.list(), [
      { id, name: "ChatGPT Desktop", chatgpt: true, connected: false },
    ]);
    assert(!readFileSync(file).includes(token));
    const rpc = open(
      process.platform === "win32" ? launch : launch.slice(0, 1),
    );
    const meta = {
      "io.modelcontextprotocol/protocolVersion": "2026-07-28",
      "io.modelcontextprotocol/clientCapabilities": {},
    };
    const call = (name, args) =>
      rpc("tools/call", { name, arguments: args, _meta: meta });
    await rpc("server/discover", { _meta: meta });
    const { taskId } = JSON.parse(
      (await call("start", { mode: "focused", view: "summary" })).content[0]
        .text,
    );
    assert.ok(taskId);
    await call("cancel", { taskId });
    assert.deepEqual(actions, ["start", "cancel"]);
    assert.equal(setup.revoke(id), true);
    assert(!existsSync(file));
    assert.equal((await call("start", {})).isError, true);
    const second = await setup.install();
    assert.ok(second.id);
    writeFileSync(file, "outra chave");
    assert.equal(setup.revoke(second.id), false);
    assert.equal((await setup.install()).error, "existing");
    assert.equal(readFileSync(file, "utf8"), "outra chave");
    assert.deepEqual(broker.list(), []);
    console.log(
      "OK ZIP, descoberta, autorização ausente, consulta e revogação",
      process.platform,
    );
  } finally {
    child?.kill();
    await broker.close();
    rmSync(dir, { recursive: true, force: true });
  }
}

"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const fs = require("node:fs");
const os = require("node:os");
const { spawn } = require("node:child_process");
const { once } = require("node:events");
const { setTimeout: wait } = require("node:timers/promises");
const { createBroker } = require("../desktop/broker.cjs");
const { lines } = require("../desktop/mcp.cjs");

test(
  "stdio MCP over Windows pipes, isolated grants and review lifecycle",
  { timeout: 20000 },
  async (t) => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "oliva-"));
    const children = new Set();
    const events = [];
    const reviews = [];
    let busy,
      changes = 0;
    const config = {
      dir,
      changed() {
        changes++;
      },
      async request(msg) {
        events.push(msg);
        if (msg.action === "disconnect") {
          if (msg.session === busy) busy = undefined;
          return {};
        }
        if (msg.action === "start") {
          if (busy) throw Error("Ocupado");
          busy = msg.session;
          return { title: "Ação", items: [], types: ["Ideia"] };
        }
        if (busy !== msg.session) throw Error("Sem tarefa");
        if (msg.action === "propose") reviews.push(msg.ops);
        busy = undefined;
        return { ok: true };
      },
    };
    let broker = createBroker(config);
    t.after(async () => {
      for (const child of children) child.kill();
      await broker.close();
      fs.rmSync(dir, { recursive: true, force: true });
    });
    async function connect(token, protocolVersion = "2025-06-18") {
      const child = spawn(
        process.execPath,
        [require.resolve("../desktop/mcp.cjs")],
        {
          env: { ...process.env, OLIVA_TOKEN: token },
          windowsHide: true,
          stdio: ["pipe", "pipe", "inherit"],
        },
      );
      children.add(child);
      child.once("exit", () => children.delete(child));
      const reader = lines(child.stdout);
      let seq = 0;
      async function rpc(method, params) {
        const id = ++seq;
        child.stdin.write(
          JSON.stringify({ jsonrpc: "2.0", id, method, params }) + "\n",
        );
        const response = JSON.parse((await reader.next()).value);
        assert.equal(response.id, id);
        assert.equal(response.error, undefined);
        return response.result;
      }
      const info = await rpc("initialize", { protocolVersion });
      assert.equal(info.protocolVersion, protocolVersion);
      child.stdin.write(
        '{"jsonrpc":"2.0","method":"notifications/initialized"}\n',
      );
      assert.deepEqual(await rpc("ping"), {});
      assert.deepEqual(
        (await rpc("tools/list")).tools.map((x) => x.name),
        ["start", "propose", "cancel", "list_items", "search", "read_item", "organize"],
      );
      return {
        call: (name, args = {}) => rpc("tools/call", { name, arguments: args }),
        async end() {
          const exit = once(child, "exit");
          child.stdin.end();
          assert.equal((await exit)[0], 0);
          await wait(20);
        },
      };
    }
    const a = broker.create("Alice");
    const b = broker.create("Bob");
    assert.ok(
      !fs
        .readFileSync(path.join(dir, "oliva-clients.json"), "utf8")
        .includes(a.token.split(".")[2]),
    );
    const bad = await connect(
      a.token.slice(0, -1) + (a.token.endsWith("a") ? "b" : "a"),
    );
    assert.ok((await bad.call("start")).isError);
    assert.equal(events.length, 0);
    await bad.end();
    for (const version of ["2025-11-25", "2025-03-26", "2024-11-05"]) {
      const legacy = await connect(a.token, version);
      await legacy.end();
    }
    const alice = await connect(a.token);
    const bob = await connect(b.token);
    assert.ok(broker.list().every((c) => c.connected));
    assert.ok((await alice.call("start", { session: "spoof" })).isError);
    assert.equal(
      JSON.parse((await alice.call("start")).content[0].text).title,
      "Ação",
    );
    assert.equal(events.at(-1).mode, "auto");
    const first = busy;
    assert.ok((await bob.call("start")).isError);
    assert.ok((await bob.call("cancel")).isError);
    assert.ok((await bob.call("read_item", {id:"x"})).isError);
    for (const [name, args] of [
      ["list_items", {limit: 51}],
      ["search", {query: "  "}],
      ["read_item", {id: "x", session: first}],
      ["organize", {ids: []}],
    ]) assert.ok((await alice.call(name, args)).isError);
    assert.ok(
      (
        await alice.call("propose", {
          ops: [{ op: "move", id: "x", index: -1 }],
        })
      ).isError,
    );
    assert.equal(first, busy);
    broker.revoke(a.id);
    assert.equal(busy, undefined);
    assert.equal(events.at(-1).action, "disconnect");
    assert.deepEqual(broker.list(), [
      { name: "Bob", id: b.id, connected: true },
    ]);
    assert.ok((await alice.call("start")).isError);
    await alice.end();
    await bob.call("start", { mode: "new" });
    assert.equal(events.at(-1).mode, "new");
    assert.notEqual(first, busy);
    const ops = [
      { op: "rename", title: "T" },
      { op: "add", title: "Item", ref: "r" },
      { op: "add", parentId: "r", title: "Filho" },
    ];
    assert.ok(!(await bob.call("propose", { ops })).isError);
    await broker.close();
    await wait(40);
    assert.ok((await bob.call("start")).isError);
    assert.deepEqual(reviews, [ops]);
    broker = createBroker(config);
    assert.deepEqual(broker.list(), [
      { name: "Bob", id: b.id, connected: false },
    ]);
    assert.ok(!(await bob.call("start")).isError);
    const previous = busy;
    const other = await connect(b.token);
    assert.ok((await other.call("cancel")).isError);
    assert.equal(busy, previous);
    await bob.end();
    assert.equal(busy, undefined);
    assert.ok(broker.list()[0].connected);
    await other.call("start");
    assert.ok(busy);
    await other.call("cancel");
    assert.equal(busy, undefined);
    await other.call("start");
    await other.end();
    assert.equal(busy, undefined);
    assert.ok(changes >= 8);
  },
);

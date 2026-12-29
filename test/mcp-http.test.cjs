const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { tmpdir } = require("node:os");
const { createBroker } = require("../desktop/broker.cjs");

test(
  "MCP HTTP local, autorização, isolamento e reinício",
  { timeout: 15000 },
  async (t) => {
    const dir = fs.mkdtempSync(path.join(tmpdir(), "oliva-url-"));
    const actions = [];
    const options = {
      dir,
      httpPort: 0,
      request: async (task) => {
        actions.push(task);
        return task.action === "start" ? { title: "Projeto" } : { ok: true };
      },
    };
    let broker = createBroker(options);
    t.after(async () => {
      await broker.close();
      fs.rmSync(dir, { recursive: true, force: true });
    });
    assert.equal(broker.httpUrl(), null);
    const local = broker.create("Local");
    assert.equal(broker.httpUrl(), null);
    const a = await broker.createHttp("A");
    const b = await broker.createHttp("B");
    assert.match(a.url, /^http:\/\/127\.0\.0\.1:\d+\/mcp$/);
    assert.equal(a.url, b.url);
    assert(
      !fs
        .readFileSync(path.join(dir, "oliva-clients.json"), "utf8")
        .includes(a.token.split(".").at(-1)),
    );
    const version = "2026-07-28";
    const meta = {
      "io.modelcontextprotocol/protocolVersion": version,
      "io.modelcontextprotocol/clientCapabilities": {},
    };
    const post = (method, params = {}, extra = {}, grant = a, modern = true) =>
      fetch(grant.url, {
        method: "POST",
        headers: {
          Connection: "close",
          Authorization: "Bearer " + grant.token,
          Accept: "application/json, text/event-stream",
          "Content-Type": "application/json",
          ...(modern && {
            "MCP-Protocol-Version": version,
            "Mcp-Method": method,
            ...(params.name && { "Mcp-Name": params.name }),
          }),
          ...extra,
        },
        body: JSON.stringify({
          jsonrpc: "2.0",
          id: 1,
          method,
          params: { ...(modern && { _meta: meta }), ...params },
        }),
      }).catch((cause) => {
        throw Error(
          "HTTP " +
            method +
            " / " +
            (params.name ?? "MCP") +
            " after " +
            actions.length +
            " actions",
          { cause },
        );
      });
    const call = async (name, args = {}, grant = a) =>
      (
        await (
          await post("tools/call", { name, arguments: args }, {}, grant)
        ).json()
      ).result;
    for (const token of ["", local.token, a.token + "x"])
      assert.equal(
        (await post("tools/list", {}, { Authorization: "Bearer " + token }))
          .status,
        401,
      );
    assert.equal(
      (await post("tools/list", {}, { Origin: "https://example.org" })).status,
      403,
    );
    assert.equal(
      (await post("tools/list", {}, { "Mcp-Method": "ping" })).status,
      400,
    );
    assert.equal(
      (await post("tools/call", { name: "start" }, { "Mcp-Name": "search" }))
        .status,
      400,
    );
    assert.equal((await post("server/discover")).status, 200);
    assert.equal(
      (await (await post("tools/list")).json()).result.tools.length,
      7,
    );
    assert.equal(actions.length, 0);
    const { taskId } = JSON.parse((await call("start")).content[0].text);
    assert.ok(taskId);
    assert.equal((await call("list_items", { taskId }, b)).isError, true);
    await call("list_items", { taskId });
    assert.deepEqual(
      actions.map((x) => x.action),
      ["start", "list_items"],
    );
    assert.equal(actions[0].session, actions[1].session);
    broker.revoke(a.id);
    assert.equal(actions.at(-1).action, "disconnect");
    assert.equal((await post("tools/list")).status, 401);
    const init = await post(
      "initialize",
      { protocolVersion: "2025-11-25" },
      {},
      b,
      false,
    );
    const session = init.headers.get("mcp-session-id");
    assert.ok(session);
    assert.equal(
      (await post("tools/list", {}, { "Mcp-Session-Id": "wrong" }, b, false))
        .status,
      404,
    );
    assert.equal(
      (await post("tools/list", {}, { "Mcp-Session-Id": session }, b, false))
        .status,
      200,
    );
    await broker.close();
    broker = createBroker(options);
    await broker.httpReady;
    assert.equal(broker.httpUrl(), b.url);
    assert.equal((await post("tools/list", {}, {}, b)).status, 200);
    broker.revoke(b.id);
    assert.equal(broker.httpUrl(), null);
    await assert.rejects(fetch(b.url));
  },
);

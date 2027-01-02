"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const net = require("node:net");
const { createBroker } = require("../desktop/broker.cjs");
const { cursorSetup } = require("../desktop/cursor.cjs");
const { chatgptSetup } = require("../desktop/chatgpt.cjs");

test("Cursor assisted setup preserves other MCP servers, supports replace and clean revoke", async (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "oliva-cursor-"));
  const dir = path.join(root, "data");
  const home = path.join(root, "home");
  const broker = createBroker({ dir, request: async () => ({ ok: true }) });
  t.after(async () => {
    await broker.close();
    fs.rmSync(root, { recursive: true, force: true });
  });
  const mcpDir = path.join(home, ".cursor");
  fs.mkdirSync(mcpDir, { recursive: true });
  const mcpFile = path.join(mcpDir, "mcp.json");
  fs.writeFileSync(
    mcpFile,
    JSON.stringify({ mcpServers: { other: { command: "npx", args: ["other-mcp"] } } }, null, 2),
  );
  const setup = cursorSetup({
    broker,
    dir,
    home,
    bridge: "/app/bridge/mcp.cjs",
    runtime: async () => "/app/node.exe",
    protect: async (token) => Buffer.from("dpapi:" + token),
  });
  const first = await setup.install();
  assert.ok(first.id);
  const saved = JSON.parse(fs.readFileSync(mcpFile, "utf8"));
  assert.deepEqual(saved.mcpServers.other, { command: "npx", args: ["other-mcp"] });
  assert.equal(saved.mcpServers.oliva.command, "/app/node.exe");
  assert.equal(saved.mcpServers.oliva.args[1], "--cursor");
  assert.ok(!fs.readFileSync(mcpFile, "utf8").includes("dpapi:"));
  assert.deepEqual(await setup.install(), { error: "existing" });
  const replaced = await setup.install({ replace: true });
  assert.ok(replaced.id && replaced.id !== first.id);
  assert.equal(broker.list().filter((c) => c.cursor).length, 1);
  assert.equal(await setup.revoke(replaced.id), true);
  const after = JSON.parse(fs.readFileSync(mcpFile, "utf8"));
  assert.equal(after.mcpServers.oliva, undefined);
  assert.deepEqual(after.mcpServers.other, { command: "npx", args: ["other-mcp"] });
  fs.writeFileSync(mcpFile, "{broken json");
  assert.deepEqual(await setup.install(), { error: "config" });
});

test("ChatGPT setup supports replacing an existing protected key atomically", async (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "oliva-chatgpt-"));
  const dir = path.join(root, "data");
  const localAppData = path.join(root, "local");
  const broker = createBroker({ dir, request: async () => ({ ok: true }) });
  t.after(async () => {
    await broker.close();
    fs.rmSync(root, { recursive: true, force: true });
  });
  const setup = chatgptSetup({
    broker,
    localAppData,
    protect: async (token) => Buffer.from("enc:" + token),
  });
  const first = await setup.install();
  assert.ok(first.id);
  assert.deepEqual(await setup.install(), { error: "existing" });
  const replaced = await setup.install({ replace: true });
  assert.ok(replaced.id && replaced.id !== first.id);
  assert.equal(broker.list().filter((c) => c.chatgpt).length, 1);
  assert.equal(setup.revoke(replaced.id), true);
  assert.equal(fs.existsSync(path.join(localAppData, "Oliva", "chatgpt.bin")), false);
});

test("HTTP MCP accepts localhost, concurrent sessions, version negotiation, and port fallback", async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "oliva-http-compat-"));
  let broker = createBroker({ dir, httpPort: 0, request: async () => ({ ok: true }) });
  let blocker;
  t.after(async () => {
    if (blocker) await new Promise((r) => blocker.close(r));
    await broker.close();
    fs.rmSync(dir, { recursive: true, force: true });
  });
  const grant = await broker.createHttp("Cursor HTTP");
  const parsed = new URL(grant.url);
  const localhostUrl = `http://localhost:${parsed.port}/mcp`;
  const headers = {
    Authorization: "Bearer " + grant.token,
    "Content-Type": "application/json",
    Accept: "application/json, text/event-stream",
  };
  // 1. localhost works with version negotiation (2024-11-05 -> 2025-11-25)
  const init1 = await fetch(localhostUrl, {
    method: "POST",
    headers,
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: 1,
      method: "initialize",
      params: { protocolVersion: "2024-11-05", capabilities: {} },
    }),
  });
  assert.equal(init1.status, 200);
  const sid1 = init1.headers.get("mcp-session-id");
  assert.ok(sid1);
  const body1 = await init1.json();
  assert.equal(body1.result.protocolVersion, "2025-11-25");

  // 2. Second concurrent window with same token does not invalidate first session
  const init2 = await fetch(grant.url, {
    method: "POST",
    headers,
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: 2,
      method: "initialize",
      params: { protocolVersion: "2025-11-25", capabilities: {} },
    }),
  });
  assert.equal(init2.status, 200);
  const sid2 = init2.headers.get("mcp-session-id");
  assert.ok(sid2 && sid2 !== sid1);

  const list1 = await fetch(localhostUrl, {
    method: "POST",
    headers: { ...headers, "Mcp-Session-Id": sid1 },
    body: JSON.stringify({ jsonrpc: "2.0", id: 3, method: "tools/list", params: {} }),
  });
  assert.equal(list1.status, 200);
  const list2 = await fetch(grant.url, {
    method: "POST",
    headers: { ...headers, "Mcp-Session-Id": sid2 },
    body: JSON.stringify({ jsonrpc: "2.0", id: 4, method: "tools/list", params: {} }),
  });
  assert.equal(list2.status, 200);

  // 3. Cross-site Origin is still blocked
  const evil = await fetch(localhostUrl, {
    method: "POST",
    headers: { ...headers, Origin: "https://evil.example" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 5, method: "tools/list", params: {} }),
  });
  assert.equal(evil.status, 403);

  // 4. Diagnose reports healthy state
  const diag = broker.diagnose();
  assert.equal(diag.pipeReady, true);
  assert.equal(diag.httpUrl, grant.url);
  assert.equal(diag.connectedCount, 1);

  // 5. Port fallback when saved port is occupied on restart
  const occupiedPort = Number(parsed.port);
  await broker.close();
  blocker = net.createServer();
  await new Promise((resolve, reject) => {
    blocker.once("error", reject);
    blocker.listen(occupiedPort, "127.0.0.1", resolve);
  });
  broker = createBroker({ dir, httpPort: 0, request: async () => ({ ok: true }) });
  await broker.httpReady;
  assert.ok(broker.httpUrl());
  assert.notEqual(broker.httpUrl(), grant.url);
});

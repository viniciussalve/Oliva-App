import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";
import { createBroker } from "../desktop/broker.cjs";
import { lines } from "../desktop/mcp.cjs";

const browser = await chromium.launch(
  process.env.CHROMIUM_PATH
    ? { executablePath: process.env.CHROMIUM_PATH }
    : { channel: "msedge" },
);
const page = await browser.newPage({ offline: true });
page.setDefaultTimeout(4500);
const dir = mkdtempSync(join(tmpdir(), "oliva-mcp-"));
let hold;
const broker = createBroker({
  dir,
  async request(task) {
    const result = await page.evaluate((task) => window.receive(task), task);
    if (hold?.action === task.action) {
      hold.enter();
      await hold.gate;
    }
    return result;
  },
});
const grant = broker.create("Teste MCP");
const client = spawn(
  process.execPath,
  [fileURLToPath(new URL("../desktop/mcp.cjs", import.meta.url))],
  {
    env: { ...process.env, OLIVA_TOKEN: grant.token },
    stdio: ["pipe", "pipe", "inherit"],
  },
);
const reader = lines(client.stdout);
const version = "io.modelcontextprotocol/protocolVersion";
const meta = {
  [version]: "2026-07-28",
  "io.modelcontextprotocol/clientCapabilities": {},
};
let id = 0,
  taskId;
function send(method, params, requestId) {
  client.stdin.write(
    JSON.stringify({ jsonrpc: "2.0", id: requestId, method, params }) + "\n",
  );
}
async function rpc(method, params = {}, error) {
  send(method, { _meta: meta, ...params }, ++id);
  const raw = (await reader.next()).value;
  assert(!raw.includes(grant.token.split(".")[2]));
  const reply = JSON.parse(raw);
  assert.equal(reply.id, id);
  if (error) {
    assert.equal(reply.error.code, error);
    return reply.error.data;
  }
  assert(!reply.error);
  assert.equal(reply.result.resultType, "complete");
  assert.equal(
    reply.result._meta["io.modelcontextprotocol/serverInfo"].name,
    "oliva",
  );
  return reply.result;
}
async function call(name, args = {}) {
  const reply = await rpc("tools/call", {
    name,
    arguments: name === "start" ? args : { taskId, ...args },
  });
  if (reply.isError) throw Error(reply.content[0].text);
  const value = JSON.parse(reply.content[0].text);
  if (name === "start") {
    taskId = value.taskId;
    assert.match(taskId, /^[a-f0-9-]{36}$/);
  }
  return value;
}
async function pauseCall(name, args) {
  const entered = new Promise((enter) => {
    hold = { action: name, enter };
    hold.gate = new Promise((release) => {
      hold.release = release;
    });
  });
  send(
    "tools/call",
    { _meta: meta, name, arguments: { taskId, ...args } },
    ++id,
  );
  await entered;
  return id;
}
const watchdog = setTimeout(() => client.kill(), 30000);
try {
  await page.addInitScript(() => {
    window.olivaDesktop = {
      list: async () => [],
      subscribe(_, receive) {
        window.receive = receive;
        return () => {};
      },
    };
  });
  await page.goto(new URL("../dist/index.html", import.meta.url).href);
  const button = (name) => page.getByRole("button", { name, exact: true });
  await button("Usar exemplos").click();
  await rpc("tools/list", { _meta: undefined }, -32602);
  await rpc("tools/list", { _meta: { [version]: meta[version] } }, -32602);
  const unsupported = await rpc(
    "tools/call",
    { _meta: { ...meta, [version]: "1900-01-01" }, name: "start" },
    -32022,
  );
  assert.equal(unsupported.requested, "1900-01-01");
  const direct = await rpc("tools/list");
  const discovery = await rpc("server/discover");
  assert.deepEqual(discovery.supportedVersions, unsupported.supported);
  assert.deepEqual(discovery.capabilities, { tools: {} });
  assert.deepEqual((await rpc("tools/list")).tools, direct.tools);
  await rpc("tools/call", { name: "unknown" }, -32602);
  await rpc("tools/call", { name: "start", arguments: [] }, -32602);
  assert.equal(broker.list()[0].connected, false);
  await assert.rejects(call("search", { query: "Design" }), /tarefa ativa/);
  const start = async () => {
    await page.locator('.card[aria-label="Estúdio"] h2').click();
    return call("start", { mode: "focused", view: "summary" });
  };
  const summary = await start();
  assert.equal(summary.title, "Estúdio");
  assert(!("items" in summary));
  await assert.rejects(call("list_items", { taskId: "wrong" }), /tarefa ativa/);
  const slow = await pauseCall("list_items", {});
  send("notifications/cancelled", { requestId: slow });
  send(
    "tools/call",
    { _meta: meta, name: "cancel", arguments: { taskId } },
    ++id,
  );
  send("notifications/cancelled", { requestId: id });
  await rpc("ping");
  hold.release();
  hold = null;
  const roots = await call("list_items", { limit: 1 });
  assert.equal(roots.nextOffset, 1);
  assert.notEqual(
    (await call("list_items", { offset: 1 })).items[0].id,
    roots.items[0].id,
  );
  const design = (await call("search", { query: "proximos passos" })).items[0];
  assert.equal(design.title, "Design");
  assert(!("note" in design));
  assert.equal((await call("search", { query: "MASP" })).total, 0);
  const note = await call("read_item", { id: design.id });
  assert.match(note.note, /Próximos passos/);
  await assert.rejects(call("read_item", { id: "outside" }), /coluna/);
  const people = await call("list_items", { parentId: design.id });
  const ids = people.items.slice(0, 2).map((item) => item.id);
  await assert.rejects(
    call("organize", { ids: [design.id, ids[0]] }),
    /descendente/,
  );
  await assert.rejects(
    call("organize", { ids: [ids[0], ids[0]] }),
    /argumentos inválidos/,
  );
  const group = { ids, parentId: design.id, groupTitle: "Equipe criativa" };
  const proposal = await pauseCall("organize", group);
  send("notifications/cancelled", { requestId: proposal });
  await rpc("ping");
  hold.release();
  hold = null;
  await assert.rejects(call("list_items"), /tarefa ativa/);
  await button("Rejeitar").click();
  assert.equal(await button("Equipe criativa").count(), 0);
  const oldId = taskId;
  await start();
  await assert.rejects(call("list_items", { taskId: oldId }), /tarefa ativa/);
  await call("organize", group);
  await button("Aceitar").click();
  await button("Equipe criativa").waitFor();
  await page.locator('.app[data-status="Salvo"]').waitFor();
  await page.reload();
  await start();
  const match = await call("search", { query: "marina", type: "person" });
  assert.equal(
    match.items[0].parentId,
    (await call("search", { query: "Equipe criativa" })).items[0].id,
  );
  await call("cancel");
  await assert.rejects(call("read_item", { id: design.id }), /tarefa ativa/);
  await start();
  await pauseCall("search", { query: "Design" });
  broker.revoke(grant.id);
  const denied = JSON.parse((await reader.next()).value);
  assert.equal(denied.id, id);
  assert.equal(denied.result.isError, true);
  assert(!JSON.stringify(denied).includes("Design"));
  hold.release();
  await assert.rejects(call("start"), /Abra o Oliva/);
  console.log(
    "OK MCP local: consulta, escopo, revisão, persistência e cancelamento",
  );
} finally {
  clearTimeout(watchdog);
  hold?.release();
  client.kill();
  await broker.close();
  await browser.close();
  rmSync(dir, { recursive: true, force: true });
}

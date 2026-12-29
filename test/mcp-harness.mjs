import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { createInterface } from "node:readline";
import { _electron } from "playwright-core";
import codex from "../desktop/codex.cjs";

const dir = mkdtempSync(join(tmpdir(), "oliva-harness-"));
const profile = join(dir, "codex");
mkdirSync(profile);
const report = { runs: [], servers: {} };
let app, harness;

async function startHarness(stdio, http, control) {
  const quote = JSON.stringify;
  writeFileSync(
    join(profile, "config.toml"),
    `
[mcp_servers.oliva]
command = ${quote(process.platform === "win32" && process.env.OLIVA_EXE ? stdio.command : process.execPath)}
args = ${quote(stdio.args)}
cwd = ${quote(dir)}
env_vars = ["OLIVA_TOKEN"]

[mcp_servers.oliva_http]
url = ${quote(http.url)}
bearer_token_env_var = "OLIVA_HTTP_TEST_TOKEN"

[mcp_servers.oliva_control]
url = ${quote(control.url)}
bearer_token_env_var = "OLIVA_CONTROL_TOKEN"
`,
  );
  const env = {
    HOME: dir,
    USERPROFILE: dir,
    CODEX_HOME: profile,
    OLIVA_TOKEN: stdio.env.OLIVA_TOKEN,
    OLIVA_HTTP_TEST_TOKEN: http.token,
    OLIVA_CONTROL_TOKEN: control.token,
  };
  for (const name of [
    "PATH",
    "SystemRoot",
    "PATHEXT",
    "TEMP",
    "TMP",
    "TMPDIR",
    "LANG",
    "LD_LIBRARY_PATH",
  ]) {
    if (process.env[name]) env[name] = process.env[name];
  }
  const [command, ...args] = process.env.CODEX_EXE
    ? [process.env.CODEX_EXE]
    : await codex.findCli(async () => process.execPath);
  harness = spawn(command, [...args, "app-server"], {
    env,
    cwd: dir,
    stdio: ["pipe", "pipe", "ignore"],
    windowsHide: true,
  });
  const redact = (text) =>
    text
      .replaceAll(control.token, "[redacted]")
      .replaceAll(http.token, "[redacted]")
      .replaceAll(stdio.env.OLIVA_TOKEN, "[redacted]")
      .slice(0, 260);
  const pending = new Map();
  let next = 0;
  const send = (message) => harness.stdin.write(JSON.stringify(message) + "\n");
  harness.stdin.on("error", () => {});
  const stop = () => {
    for (const reject of pending.values())
      reject({ error: { message: "Codex encerrou" } });
  };
  harness.on("error", stop);
  harness.on("exit", stop);
  createInterface({ input: harness.stdout }).on("line", (line) => {
    const message = JSON.parse(line);
    if (message.method && message.id !== undefined) {
      send({
        id: message.id,
        error: { code: -32601, message: "Unsupported in test" },
      });
      return;
    }
    pending.get(message.id)?.(message);
  });
  const rpc = (method, params) =>
    new Promise((resolve, reject) => {
      const id = ++next;
      const timer = setTimeout(() => {
        pending.delete(id);
        reject(Error("Timeout: " + method));
      }, 25000);
      pending.set(id, (message) => {
        clearTimeout(timer);
        pending.delete(id);
        if (message.error)
          reject(Error(method + " " + redact(message.error.message)));
        else resolve(message.result);
      });
      send({ id, method, params });
    });
  return { rpc, send, redact };
}

try {
  rmSync("dist/mcp-harness.json", { force: true });
  app = await _electron.launch({
    executablePath:
      process.env.OLIVA_EXE ||
      process.env.OLIVA_ELECTRON ||
      resolve("pack/node_modules/electron/dist/electron.exe"),
    cwd: dir,
    args: [
      ...(process.env.OLIVA_EXE ? [] : [resolve("desktop/main.cjs")]),
      "--user-data-dir=" + join(dir, "profile"),
      ...(process.platform === "linux" && !process.env.DISPLAY
        ? ["--no-sandbox", "--disable-gpu", "--ozone-platform=headless"]
        : []),
    ],
  });
  const p = await app.firstWindow();
  p.setDefaultTimeout(6000);
  await p.setViewportSize({ width: 1250, height: 790 });
  const btn = (name) => p.getByRole("button", { name, exact: true });
  await btn("Usar exemplos").click();
  const stdio = await p.evaluate(() =>
    window.olivaDesktop.create("Harness stdio"),
  );
  const http = await p.evaluate(() =>
    window.olivaDesktop.createHttp("Harness HTTP"),
  );
  const control = await p.evaluate(() =>
    window.olivaDesktop.createHttp("Controle HTTP"),
  );
  const { rpc, send, redact } = await startHarness(stdio, http, control);
  const init = await rpc("initialize", {
    clientInfo: { name: "oliva_test", version: "1.0.0" },
    capabilities: { experimentalApi: true },
  });
  report.client = init.userAgent
    ?.split(" ")[0]
    .replace("oliva_test", "codex app-server");
  send({ method: "initialized", params: {} });
  const { thread } = await rpc("thread/start", { cwd: dir, ephemeral: true });
  const threadId = thread.id;
  for (const [server, grant] of [
    ["oliva", stdio],
    ["oliva_http", http],
    ["oliva_control", control],
  ]) {
    const status = await rpc("mcpServerStatus/list", {
      threadId,
      serverName: server,
    });
    const entry = status.data.find((s) => s.name === server);
    const inventory = entry?.tools;
    assert.ok(
      inventory?.start,
      server + " sem ferramentas " + redact(entry?.toolsError || ""),
    );
    const names = Object.keys(inventory).sort();
    assert.deepEqual(names, [
      "cancel",
      "list_items",
      "organize",
      "propose",
      "read_item",
      "search",
      "start",
    ]);
    const modern = !!inventory.search.inputSchema.properties.taskId;
    let taskId;
    async function call(tool, args = {}) {
      const result = await rpc("mcpServer/tool/call", {
        server,
        threadId,
        tool,
        arguments: modern && tool !== "start" ? { ...args, taskId } : args,
      });
      if (result.isError) throw Error(redact(result.content[0].text));
      const data = JSON.parse(result.content[0].text);
      if (tool === "start") taskId = data.taskId;
      return data;
    }
    const start = async () => {
      await p.locator('.card[aria-label="Estúdio"] h2').click();
      const summary = await call("start", { mode: "focused", view: "summary" });
      assert.equal(summary.title, "Estúdio");
      assert(!summary.items);
    };
    for (let round = 1; round <= 3; round++) {
      const begin = Date.now();
      await start();
      const design = (await call("search", { query: "proximos passos" }))
        .items[0];
      assert.equal(design.title, "Design");
      assert.match(
        (await call("read_item", { id: design.id })).note,
        /Próximos passos/,
      );
      assert.equal((await call("search", { query: "MASP" })).total, 0);
      await call("cancel");
      report.runs.push({ server, round, ms: Date.now() - begin });
      console.log("OK", server, round);
    }
    for (const accept of [false, true]) {
      await start();
      const title = "Proposta " + server;
      const proposal = await call("propose", { ops: [{ op: "add", title }] });
      assert.equal(proposal.status, "pending_user_review");
      await btn(accept ? "Aceitar" : "Rejeitar").click();
      if (accept) await btn(title).waitFor();
      else assert.equal(await btn(title).count(), 0);
    }
    await p.locator('.app[data-status="Salvo"]').waitFor();
    await p.evaluate((id) => window.olivaDesktop.revoke(id), grant.id);
    await assert.rejects(
      call("start", { mode: "focused", view: "summary" }),
      grant === http
        ? /authentication required|401|unauthorized/i
        : /Oliva|transport|send|connection|closed|authentication required/i,
    );
    if (grant === http) {
      const denied = await fetch(http.url, {
        method: "POST",
        headers: { Authorization: "Bearer " + http.token },
      });
      assert.equal(denied.status, 401);
      report.revokedHttpStatus = denied.status;
    }
    report.servers[server] = {
      tools: names,
      modern,
      rejected: true,
      accepted: true,
      revoked: true,
    };
    console.log("OK revisão e revogação", server);
  }
  await p.reload();
  await btn("Proposta oliva").waitFor();
  await btn("Proposta oliva_http").waitFor();
  await btn("Proposta oliva_control").waitFor();
  writeFileSync(
    "dist/mcp-harness.json",
    JSON.stringify({ ...report, passed: true }, null, 2),
  );
  console.log("OK persistência · dist/mcp-harness.json");
} finally {
  if (harness?.pid && harness.exitCode === null && !harness.signalCode) {
    const exit = once(harness, "exit").catch(() => {});
    harness.stdin.end();
    const timer = setTimeout(() => harness.kill(), 2500);
    await exit;
    clearTimeout(timer);
  }
  if (app) await app.close();
  rmSync(dir, { recursive: true, force: true, maxRetries: 3 });
}

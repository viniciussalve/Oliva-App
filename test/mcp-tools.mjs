import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";
import { createBroker } from "../desktop/broker.cjs";
import { lines } from "../desktop/mcp.cjs";

const browser = await chromium.launch(process.env.CHROMIUM_PATH
  ? { executablePath: process.env.CHROMIUM_PATH } : { channel: "msedge" });
const page = await browser.newPage({ offline: true });
page.setDefaultTimeout(4500);
const dir = mkdtempSync(join(tmpdir(), "oliva-mcp-"));
const broker = createBroker({
  dir,
  request: task => page.evaluate(task => window.receive(task), task),
});
const client = spawn(process.execPath, [fileURLToPath(new URL("../desktop/mcp.cjs", import.meta.url))], {
  env: {...process.env, OLIVA_TOKEN:broker.create("Teste MCP").token},
  stdio:["pipe","pipe","inherit"],
});
const reader = lines(client.stdout);
let id = 0;
async function rpc(method, params) {
  client.stdin.write(JSON.stringify({jsonrpc:"2.0",id:++id,method,params})+"\n");
  const reply = JSON.parse((await reader.next()).value);
  assert.equal(reply.id, id);
  assert(!reply.error);
  return reply.result;
}
async function call(name, args = {}) {
  const reply = await rpc("tools/call", {name, arguments:args});
  if (reply.isError) throw Error(reply.content[0].text);
  return JSON.parse(reply.content[0].text);
}
try {
  await page.addInitScript(() => {
    window.olivaDesktop = {list:async()=>[], subscribe(_, receive) {
      window.receive = receive;
      return ()=>{};
    }};
  });
  await page.goto(new URL("../dist/index.html",import.meta.url).href);
  const button = name => page.getByRole("button",{name,exact:true});
  await button("Usar exemplos").click();
  await rpc("initialize", {protocolVersion:"2025-06-18"});
  await assert.rejects(call("search",{query:"Design"}), /tarefa ativa/);
  const start = async () => {
    await page.locator('.card[aria-label="Estúdio"] h2').click();
    return call("start",{mode:"focused",view:"summary"});
  };
  const summary = await start();
  assert.equal(summary.title,"Estúdio");
  assert(!("items" in summary));
  const roots = await call("list_items",{limit:1});
  assert.equal(roots.nextOffset,1);
  assert.notEqual((await call("list_items",{offset:1})).items[0].id,roots.items[0].id);
  const design = (await call("search",{query:"proximos passos"})).items[0];
  assert.equal(design.title,"Design");
  assert(!("note" in design));
  assert.equal((await call("search",{query:"MASP"})).total,0);
  const note = await call("read_item",{id:design.id});
  assert.match(note.note,/Próximos passos/);
  await assert.rejects(call("read_item",{id:"outside"}),/coluna/);
  const people = await call("list_items",{parentId:design.id});
  const ids = people.items.slice(0,2).map(item=>item.id);
  await assert.rejects(call("organize",{ids:[design.id,ids[0]]}),/descendente/);
  await assert.rejects(call("organize",{ids:[ids[0],ids[0]]}),/argumentos inválidos/);
  const group = {ids, parentId:design.id, groupTitle:"Equipe criativa"};
  assert.equal((await call("organize",group)).status,"pending_user_review");
  await assert.rejects(call("list_items"), /tarefa ativa/);
  await button("Rejeitar").click();
  assert.equal(await button("Equipe criativa").count(),0);
  await start();
  await call("organize",group);
  await button("Aceitar").click();
  await button("Equipe criativa").waitFor();
  await page.locator('.app[data-status="Salvo"]').waitFor();
  await page.reload();
  await start();
  const match = await call("search",{query:"marina",type:"person"});
  assert.equal(match.items[0].parentId,(await call("search",{query:"Equipe criativa"})).items[0].id);
  await call("cancel");
  await assert.rejects(call("read_item",{id:design.id}), /tarefa ativa/);
  console.log("OK MCP local: consulta, escopo, revisão, persistência e cancelamento");
} finally {
  client.kill();
  await broker.close();
  await browser.close();
  rmSync(dir,{recursive:true,force:true});
}

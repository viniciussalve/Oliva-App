const launchOliva = require("./electron.cjs"),
  assert = require("node:assert/strict"),
  path = require("path"),
  fs = require("fs"),
  os = require("os"),
  { spawn } = require("child_process"),
  { createInterface } = require("readline");
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "oliva-test-"));
const clients = [];
async function client(config) {
  const c = spawn(config.command, config.args, {
    cwd: dir,
    env: { ...process.env, ...config.env },
    windowsHide: true,
  });
  clients.push(c);
  c.stderr.on("data", (d) => console.error(String(d)));
  let seq = 0;
  const lines = createInterface({ input: c.stdout })[Symbol.asyncIterator]();
  async function rpc(method, params) {
    c.stdin.write(
      JSON.stringify({ jsonrpc: "2.0", method, id: ++seq, params }) + "\n",
    );
    const line = await lines.next();
    assert(!line.done, "client stopped");
    return JSON.parse(line.value);
  }
  const init = await rpc("initialize", {
    protocolVersion: "2025-11-25",
    capabilities: {},
    clientInfo: { name: "integration", version: "1" },
  });
  assert(init.result, JSON.stringify(init));
  c.stdin.write(
    JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" }) +
      "\n",
  );
  console.log((await rpc("tools/list", {})).result.tools.map((t) => t.name));
  return async (name, args = {}) => {
    const r = await rpc("tools/call", { name, arguments: args });
    if (r.error || r.result?.isError) throw Error(JSON.stringify(r));
    return JSON.parse(r.result.content[0].text);
  };
}
(async () => {
  let app;
  try {
    app = await launchOliva(dir);
    const p = await app.firstWindow();
    p.setDefaultTimeout(5000);
    await p.setViewportSize({ width: 1250, height: 790 });
    const errors = [];
    p.on("pageerror", (e) => errors.push(e.message));
    p.on("console", (m) => {
      if (m.type() === "error") console.log(m.text().slice(0, 180));
    });
    const btn = (name) => p.getByRole("button", { name, exact: true });
    await btn("Usar exemplos").click();
    await btn(/Opções do espaço$/).click();
    const download = app.evaluate(
      ({ session }, file) =>
        new Promise((resolve) =>
          session.defaultSession.once("will-download", (e, item) => {
            item.setSavePath(file);
            item.once("done", (_, status) => resolve(status));
          }),
        ),
      path.join(dir, "backup.json"),
    );
    await btn("Exportar backup").click();
    assert.equal(await download, "completed");
    const backup = JSON.parse(
      fs.readFileSync(path.join(dir, "backup.json"), "utf8"),
    );
    backup.cols[0].title = "Importado";
    backup.cols[0].items[0].files = [
      {
        name: "privado.txt",
        data: "data:application/octet-stream;base64,cHJpdmFkbw==",
      },
    ];
    await p
      .locator('input[accept=".json,application/json"]')
      .setInputFiles({
        name: "teste.json",
        mimeType: "application/json",
        buffer: Buffer.from(JSON.stringify(backup)),
      });
    await btn("Importar").click();
    await p.getByRole("heading", { name: "Importado" }).waitFor();
    await btn("Projetos").count();
    await p.locator(".card").nth(1).locator("h2").click();
    await btn("Conectar IA").click();
    await btn("Configuração manual").click();
    await p.getByLabel("Nome do aplicativo", { exact: true }).fill("Local");
    await btn("Gerar configuração").click();
    await p.waitForTimeout(400);
    const config = JSON.parse(await p.locator(".ai-code").inputValue())
      .mcpServers.oliva;
    await p.screenshot({
      path: "dist/test-artifacts/ai-guide.png",
      mask: [p.locator(".ai-code")],
    });
    const call = await client(config);
    await btn("Fechar painel").click();
    await p.waitForTimeout(450);
    const base = await call("start", { mode: "auto" });
    assert.equal(base.title, "Projetos");
    await p.locator(".ai-busy").waitFor();
    assert.equal(await btn("Briefing").count(), 0);
    await p.screenshot({ path: "dist/test-artifacts/ai-busy.png" });
    await btn("Design").click();
    await p.keyboard.press("Control+d");
    assert.equal(await btn("Design").count(), 2);
    const row = base.items[0];
    await call("propose", {
      ops: [
        { op: "edit", id: row.id, note: "Verificar as entregas da semana." },
        { op: "add", title: "Planejamento editorial" },
      ],
    });
    await btn("Aceitar").waitFor();
    await btn(/Opções do espaço$/).click();
    await p.locator("dialog").getByText("Espaços",{exact:true}).click();
    await p.locator(".toast").filter({hasText:"tarefa de IA"}).waitFor();
    assert.equal(await p.locator(".space-grid").count(),0);
    assert.equal(await p.locator(".ai-ready .ai-progress, .ai-change small").count(),0);
    assert.equal(await p.locator(".ai-change .ai-indicator").count(),2);
    assert.equal(await p.locator(".ai-change summary").last().innerText(),"Planejamento editorial");
    await p.locator(".ai-change summary").first().click();
    await p.waitForTimeout(300);
    await p.screenshot({ path: "dist/test-artifacts/ai-review.png" });
    await btn("Aceitar").click();
    await btn("Planejamento editorial").waitFor();
    await p.keyboard.press("Control+z");
    await btn("Planejamento editorial").waitFor({ state: "detached" });
    assert.equal(await btn("Design").count(), 2);
    await call("start", { mode: "new" });
    await call("propose", {
      ops: [
        { op: "rename", title: "Nova proposta" },
        { op: "add", title: "Novo teste", ref:"group" },
        { op: "add", title: "Materiais para a caminhada fotográfica ao ar livre", parentId:"group" },
      ],
    });
    await btn("Rejeitar").waitFor();
    await p.waitForTimeout(400);
    assert.ok(await p.locator(".ai-ready .ai-label").last().evaluate(el =>
      el.title === el.textContent && el.scrollWidth > el.clientWidth &&
      el.clientHeight <= parseFloat(getComputedStyle(el).lineHeight) &&
      getComputedStyle(el).textOverflow === "ellipsis" && getComputedStyle(el).overflow === "hidden"
    ));
    await p.locator(".ai-ready").screenshot({path:"dist/test-artifacts/ai-new.png"});
    await btn("Rejeitar").click();
    assert.equal(await p.locator(".card").count(), 3);
    await call("start", {mode:"new"});
    const workshop = "Teste MCP · Oficina criativa";
    const ops = [{op:"rename",title:workshop}];
    for (const [title, ...children] of [
      ["Planejamento","Tema da oficina","Lista de materiais"],
      ["Programação","Caminhada fotográfica","Seleção das fotos"],
      ["Encerramento","Galeria coletiva","Ideias para a próxima edição"]
    ]) {
      const ref = "group" + ops.length;
      ops.push({op:"add",title,ref}, ...children.map(title => ({op:"add",title,parentId:ref})));
    }
    await call("propose",{ops});
    await btn("Aceitar").click();
    await btn("Tema da oficina").click();
    const current = await call("start",{mode:"auto"});
    assert.equal(current.title,workshop);
    const [plan,schedule,end] = current.items;
    await call("propose",{ops:[
      {op:"edit",id:plan.items[0].id,title:"Luz e sombra"},
      {op:"edit",id:plan.items[1].id,title:"Materiais para a caminhada fotográfica ao ar livre"},
      {op:"move",id:schedule.items[1].id,parentId:end.id,index:0},
      {op:"remove",id:end.items[1].id}
    ]});
    await btn("Rejeitar").waitFor();
    await p.waitForTimeout(450);
    assert.equal(await p.locator(".ai-ready .ai-indicator").count(),4);
    const removed = p.locator(".ai-ready summary[data-removed] .ai-label");
    assert.deepEqual(await removed.evaluate(el => [
      el.closest("ul").parentElement.querySelector(".ai-label").textContent,
      el.closest("li").previousElementSibling.querySelector(".ai-label").textContent,
      el.textContent, getComputedStyle(el).textDecorationLine
    ]), ["Encerramento","Galeria coletiva","Ideias para a próxima edição","line-through"]);
    assert.ok(await p.locator(".ai-ready .ai-label").evaluateAll(labels =>
      labels.length === 10 && labels.every(el => el.clientHeight <= 20 && el.title === el.textContent)
    ));
    const origin = p.locator(".ai-ready .ai-move-origin");
    assert.deepEqual(await origin.evaluate(el => [
      el.closest("ul").parentElement.querySelector(".ai-label").textContent,
      el.previousElementSibling.querySelector(".ai-label").textContent,
      el.textContent, el.getAttribute("aria-disabled"), getComputedStyle(el).opacity,
      el.querySelectorAll("summary,button,ul").length
    ]), ["Programação","Caminhada fotográfica","Seleção das fotos","true","0.55",0]);
    assert.equal(await p.locator('.ai-ready summary[aria-label="Seleção das fotos · Movido"]').count(),1);
    await p.locator(".ai-ready").screenshot({path:"dist/test-artifacts/ai-edit.png"});
    await btn("Rejeitar").click();
    await btn("Lista de materiais").waitFor();
    assert.equal(await btn("Seleção das fotos").count(),1);
    await call("start", { mode: "new" });
    clients[0].kill();
    await p.locator(".ai-busy").waitFor({ state: "detached" });
    assert.deepEqual(errors, []);
    await p.waitForTimeout(450);
    await btn(/Opções do espaço$/).click();
    await p.locator("dialog").getByText("Espaços",{exact:true}).click();
    await p.locator(".space-grid").waitFor();
    const reader=await client(config);
    await assert.rejects(reader("start"),/Abra um espaço/);
    reader && clients.at(-1).kill();
    await app.close();
    app = await launchOliva(dir);
    const next = await app.firstWindow();
    next.setDefaultTimeout(5000);
    await next.setViewportSize({ width: 1250, height: 790 });
    await next.getByRole("heading", { name: "Importado" }).waitFor();
    const again = await client(config);
    const fresh = await again("start");
    assert.deepEqual(fresh.items, []);
    await again("propose", {
      ops: [
        { op: "rename", title: "Estudos" },
        { op: "add", title: "Anotações" },
      ],
    });
    clients.at(-1).kill();
    await next.getByRole("button", { name: "Aceitar", exact: true }).click();
    await next.getByRole("heading", { name: "Estudos" }).waitFor();
    await next.locator(".card").first().locator("h2").click();
    const third = await client(config);
    const existing = await third("start");
    assert.equal(existing.title, "Importado");
    assert(!JSON.stringify(existing).includes("privado.txt"));
    await next.getByRole("button", { name: "Conectar IA" }).click();
    await next.getByRole("button", { name: "Revogar" }).click();
    await next.getByRole("button", { name: "Confirmar" }).click();
    await next.locator(".ai-busy").waitFor({ state: "detached" });
    await assert.rejects(third("start"));
    // Exercise an actual Electron close request while the last edit is pending.
    await next.keyboard.press("Escape");
    await next.getByRole("button", { name: "Anotações", exact: true }).dblclick();
    const editor = next.locator(".ProseMirror");
    await editor.click();
    await next.locator('.app[data-status="Salvo"]').waitFor();
    await next.evaluate(() => {
      const put = IDBObjectStore.prototype.put;
      IDBObjectStore.prototype.put = function (value, key) {
        if (String(key).startsWith("oliva-book:"))
          throw new DOMException("Storage full", "QuotaExceededError");
        return put.call(this, value, key);
      };
    });
    await next.keyboard.insertText("Nota pendente");
    // Electron handles beforeunload itself. A second dismissal from Playwright races it.
    next.on("dialog", (dialog) => assert.equal(dialog.type(), "beforeunload"));
    const closeWindow = () => app.evaluate(({ BrowserWindow }) =>
      BrowserWindow.getAllWindows()[0].close(),
    );
    await closeWindow();
    const warning = next.getByRole("dialog", { name: "Alterações sem salvar" });
    await warning.getByRole("button", { name: "Cancelar" }).click();
    assert.match(await editor.innerText(), /Nota pendente/);
    await closeWindow();
    await Promise.all([
      next.waitForEvent("close"),
      warning.getByRole("button", { name: "Sair sem salvar" }).click(),
    ]);
    console.log("OK desktop");
  } finally {
    clients.forEach((c) => c.kill());
    await app?.close();
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 3 });
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});

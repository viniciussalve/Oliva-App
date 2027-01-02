import http from "node:http";
import { webkit } from "playwright-core";
import { openSampleBoard, launchChromium } from "./chromium.mjs";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import path from "node:path";
const useWebKit = process.env.ENGINE === "webkit";
const server = http.createServer(async (req, res) => {
  if (req.url !== "/") {
    res.writeHead(404);
    res.end();
    return;
  }
  res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
  res.end(await readFile("dist/index.html"));
});
if (useWebKit)
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const app =
  process.env.OLIVA_URL ||
  (useWebKit
    ? "http://127.0.0.1:" + server.address().port + "/"
    : pathToFileURL(path.resolve("dist/index.html")).href);
const browser = useWebKit
  ? await webkit.launch({ headless: true })
  : await launchChromium();
const errors = [];
async function make(width, height, touch) {
  const c = await browser.newContext({
    isMobile: touch,
    hasTouch: touch,
    viewport: { width, height },
    deviceScaleFactor: touch ? 2 : 1,
    acceptDownloads: true,
    locale: "pt-BR",
  });
  const p = await c.newPage();
  p.setDefaultTimeout(3400);
  p.on("pageerror", (e) => {
    console.error(e.message, e.stack?.slice(0, 650));
    errors.push(e.message);
  });
  p.on("console", (m) => {
    if (m.type() === "error") {
      errors.push(m.text());
      console.error(m.text().slice(0, 200));
    }
  });
  await openSampleBoard(p, app);
  await p.waitForSelector(".card");
  await p.evaluate(() => document.fonts.ready);
  const button = (name, root = p) =>
    root
      .getByRole("button", { name, exact: true })
      .or(root.getByRole("menuitem", { name, exact: true }));
  const go = async (name, root = p) => {
    let n = typeof name === "string" ? button(name, root) : name;
    await (touch
      ? n.tap()
      : (await n.evaluate((el) => el.matches(".tree .node-name")))
        ? n.dblclick()
        : n.click());
  };
  const input = (label) => p.getByLabel(label, { exact: true });
  const dlg = p.locator("dialog");
  const actions = async (name, act) => {
    await go("Ações de " + name);
    await go(act, dlg);
  };
  const verify = async () => {
    // Measure after the drawer and its content finish sliding into place.
    await p.locator(".detail").evaluateAll((panels) =>
      Promise.allSettled(panels.flatMap(el => el.getAnimations().map(a => a.finished))),
    );
    const overflow = await p.evaluate(() =>
      [
        ...document.querySelectorAll(
          ".app,.card,.detail,.ol-toolbar,.sheet,.topbar,.dock,.mobile-detail,.entry,.details-scroll",
        ),
      ]
        .filter((e) => e.clientWidth > 0 && e.scrollWidth > e.clientWidth + 2)
        .map((n) => n.className),
    );
    assert.deepEqual(overflow, [], "Overflow " + JSON.stringify(overflow));
  };
  const flush = () =>
    p.waitForFunction(
      () => document.querySelector(".app")?.dataset.status === "Salvo",
    );
  const reload = async () => {
    await flush();
    await p.reload();
    await p.waitForSelector(".app");
  };
  return { p, go, button, input, dlg, actions, verify, reload, c };
}
async function desktop() {
  const { p, button, go, dlg, input, verify, reload, c } = await make(
    1440,
    900,
    false,
  );
  await verify();
  assert.equal(await p.locator(".card").count(), 3);
  assert.equal(
    await button("Design", p.locator(".tree").first()).evaluate(
      (e) => getComputedStyle(e).fontWeight,
    ),
    "550",
  );
  await go("Design");
  await p.getByRole("checkbox").nth(1).check();
  await p.locator(".rich .ProseMirror").click();
  await p.keyboard.press("Control+End");
  await p.keyboard.press("Enter");
  await p.keyboard.press("Enter");
  await p.keyboard.insertText("Notas de teste");
  await p.keyboard.press("Control+b");
  await p.keyboard.insertText(" em destaque"); await p.keyboard.press("Enter"); await p.keyboard.insertText("Referência"); await p.keyboard.press("Shift+Home");
  await p.locator('.note .ol-action[aria-label="Link"]').click();
  await dlg.locator("input").first().fill("https://example.com");

  await go("Aplicar");
  await p.locator(".note input[type=file]").setInputFiles({
    name: "rascunho.txt",
    mimeType: "text/plain",
    buffer: Buffer.from("Teste"),
  });
  await p.locator(".attachment").waitFor();
  await reload();
  assert(await p.getByRole("checkbox").nth(1).isChecked());
  assert(
    (await p.locator(".rich strong").allTextContents()).includes(
      " em destaque",
    ),
  );
  assert.equal(
    await p.locator(".rich a").getAttribute("href"),
    "https://example.com/",
  );
  assert.equal(await p.locator(".attachment a").innerText(), "rascunho.txt");
  console.log("ok edição, checklist, link, anexo e recarregamento");
  await go("Fechar painel");
  await go("Nova coluna");
  await go("Começar em branco");
  await p.locator(".column-title").fill("Apoio");
  await p.locator(".column-title").press("Enter");
  const col = p.getByRole("region", { name: "Apoio" });
  await go("Adicionar item", col);
  await input("Nome do item").evaluate((el) => {
    const data = new DataTransfer();
    data.setData("text/plain", "Acervo\n  Livro\n    Nota\n  Foto");
    el.dispatchEvent(
      new ClipboardEvent("paste", { bubbles: true, clipboardData: data }),
    );
  });
  await go("Fechar painel");
  await button("Acervo", col).waitFor();
  await button("Acervo", col).click({ button: "right" });
  await go("Duplicar item");
  assert.equal(await button("Acervo", col).count(), 2);
  await button("Livro", col).last().click({ button: "right" });
  await go("Renomear");
  await dlg.locator("input").fill("Outro livro");
  await go("Salvar");
  assert.equal(await button("Livro", col).count(), 1);
  await button("Outro livro", col).click({ button: "right" });
  await go("Excluir item");
  await go("Excluir");
  assert.equal(await button("Outro livro", col).count(), 0);
  await go("Desfazer", p.locator(".topbar"));
  await button("Outro livro", col).waitFor();
  await go("Refazer", p.locator(".topbar"));
  assert.equal(await button("Outro livro", col).count(), 0);
  await go("Opções da coluna Apoio");
  await go("Duplicar coluna");
  assert.equal(await p.getByRole("region", { name: "Apoio" }).count(), 2);
  await go(button(/^Buscar(?: Ctrl K)?$/));
  await input("Busca").fill("em destaque");
  await go(dlg.locator(".choice").first());
  assert.equal(await p.locator(".who textarea").inputValue(), "Design");
  console.log(
    "ok duplicação independente, recuos, exclusão, desfazer/refazer e pesquisa",
  );
  await go("Fechar painel");
  await p.locator(".board").evaluate((n) => (n.scrollLeft = 0));
  const from = button("Briefing"),
    to = button("Encontros");
  await from.dragTo(to);
  await button("Briefing", p.locator(".card").first()).waitFor();
  await p.keyboard.press("Control+k");
  await dlg.waitFor();
  await p.keyboard.press("Escape");
  await p.locator(".sheet").waitFor({ state: "detached" });
  console.log("ok arrastar entre colunas e atalhos");
  await go(button(/Opções do espaço$/));
  const promise = p.waitForEvent("download");
  await go("Exportar backup");
  const backup = await promise;
  assert.match(backup.suggestedFilename(), /^Oliva-.+-\d{4}-\d{2}-\d{2}\.json$/);
  const bytes = await readFile(await backup.path());
  assert.equal(JSON.parse(bytes).cols.length, 5);
  await go(button(/Opções do espaço$/));
  await go("Começar em branco", dlg);
  await go("Limpar espaço");
  assert.equal(await p.locator(".card").count(), 1);
  await go(button(/Opções do espaço$/));
  await p.locator(".app>input[type=file]").setInputFiles({
    name: "backup.json",
    mimeType: "application/json",
    buffer: bytes,
  });
  await dlg.getByText(/O backup .* substituirá o conteúdo de /).waitFor();
  await go("Importar");
  assert.equal(await p.locator(".card").count(), 5);
  await go("Design");
  await p.locator(".rich a").waitFor();
  await verify();
  console.log("ok backup e restauração de texto rico");
  await go("Alterar tipo · Item");
  await go(p.getByRole("menuitem", { name: "Criar tipo" }));
  await input("Nome").fill("Missão");
  await go("Heroicons (316)");
  assert.equal(await dlg.locator(".symbols button").count(), 316);
  await input("Buscar ícone").fill("sem correspondência");
  await dlg.getByText("Nenhum ícone encontrado.").waitFor();
  await input("Buscar ícone").fill("rocket-launch");
  const rocket = button("Foguete", dlg);
  const path = await rocket.locator("path").first().getAttribute("d");
  await go(rocket);
  await go("Criar tipo", dlg);
  await reload();
  assert.equal(
    await p.locator(".type-trigger").getAttribute("title"),
    "Alterar tipo · Missão",
  );
  assert.equal(
    await p.locator(".entry.chosen .symbol path").first().getAttribute("d"),
    path,
  );
  await go("Fechar painel");
  await go(button(/^Buscar(?: Ctrl K)?$/));
  await input("Busca").fill("@missao");
  assert.equal(await dlg.locator(".choice").count(), 1);
  console.log("ok Heroicons, busca e persistência da escolha");
  await c.close();
}
async function phone(width, height) {
  const { p, button, go, dlg, input, verify, reload, c, actions } = await make(
    width,
    height,
    true,
  );
  await verify();
  assert.equal(await p.locator(".card").count(), 1);
  assert.equal(await p.locator("aside").count(), 0);
  const short = width <= 360;
  await go("Projetos");
  await button("Novo site").waitFor();
  await go("Estúdio");
  await go("Recolher Organização");
  assert.equal(await button("Design").count(), 0);
  await go("Expandir Organização");
  await go("Design");
  await p.waitForSelector(".ProseMirror");
  await verify();
  await p.locator(".ProseMirror").focus(); await p.keyboard.press("Control+Home"); await p.keyboard.press("Shift+ArrowRight"); await go("Mais ferramentas");
  await verify();
  await go("Menos ferramentas");
  await p.getByRole("checkbox").nth(1).tap();
  assert(await p.getByRole("checkbox").nth(1).isChecked());
  await go("Marina Lopes");
  assert.equal(await input("Nome do item").inputValue(), "Marina Lopes");
  await go("Design", p.locator(".crumbs"));
  await p.waitForSelector(".ProseMirror");
  assert.equal(await p.getByRole("checkbox").nth(1).isChecked(), true);
  await go("Novo");
  await input("Nome do item").fill("Proposta");
  await go("Alterar tipo · Item");
  await go(p.getByRole("menuitem", { name: "Criar tipo" }));
  await dlg.locator("input").fill("Hipótese");
  await go("Heroicons (316)");
  await verify();
  await input("Buscar ícone").fill("lapis");
  await go("Lápis", dlg);
  await verify();
  await go("Estrela");
  await go("Rosa");
  await go("Criar tipo", dlg);
  assert.equal(await input("Nome do item").inputValue(), "Proposta");

  await verify();
  assert.equal(
    await p.locator(".type-trigger").getAttribute("title"),
    "Alterar tipo · Hipótese",
  );
  await p.locator(".ProseMirror").tap();
  await go("Ferramentas da nota"); await go("Negrito");
  await p.keyboard.insertText("Lembrete de toque");
  await p
    .locator(".ProseMirror")
    .filter({ hasText: "Lembrete de toque" })
    .waitFor();
  await p.locator(".rich:not(.empty)").waitFor();
  await p.locator(".rich strong").waitFor();
  await p.waitForFunction(
    () => document.querySelector(".app")?.dataset.status === "Salvo",
  );
  const persisted = await p.evaluate(
    () =>
      new Promise((resolve, reject) => {
        const db = indexedDB.open("keyval-store");
        db.onerror = reject;
        db.onsuccess = () => {
          const q = db.result
            .transaction("keyval")
            .objectStore("keyval")
            .get("oliva-spaces-v2");
          q.onsuccess = () => {
            const space = q.transaction.objectStore("keyval").get("oliva-book:"+q.result.last);
            space.onsuccess = () => {
            const { book, selected } = space.result;
            const find = (nodes) => nodes.flatMap((n) => [n, ...find(n.items)]);
            resolve(find(book.cols).find((n) => n.id === selected)?.note);
            db.result.close();
            };
          };
        };
      }),
  );
  assert(
    JSON.stringify(persisted || {}).includes("Lembrete de toque"),
    "Nota persistida antes de recarregar",
  );
  await reload();
  await p.locator(".ProseMirror").waitFor();
  assert.equal(
    (await p.locator(".ProseMirror").innerText()).trim(),
    "Lembrete de toque",
  );
  const previous = p.url();

  const reopened = await c.newPage();
  await reopened.goto(previous);
  await reopened.waitForSelector(".ProseMirror");
  assert.equal(
    (await reopened.locator(".ProseMirror").textContent()).trim(),
    "Lembrete de toque",
  );
  await reopened.close();
  await go("Concluir");
  await button("Proposta").waitFor();
  await button("Proposta").dragTo(button("Projetos", p.locator(".tabstrip")));
  await p
    .locator(".tabstrip .current")
    .filter({ hasText: "Projetos" })
    .waitFor();
  await go("Proposta");
  await p.goBack();
  await button("Novo item").waitFor();
  await go("Novo item");
  await go("Copiar existente");
  await input("Buscar existente").fill("Proposta");
  await go(dlg.locator(".choice").first());
  await go("Concluir");
  assert.equal(await button("Proposta").count(), 2);
  await go(button(/^Buscar(?: Ctrl K)?$/));
  await input("Busca").fill("lembrete de toque");
  assert.equal(await dlg.locator(".choice").count(), 2);
  await go("Fechar janela");
  await go("Colunas", p.locator(".dock"));
  await go("Fechar janela");
  await go("Nova coluna");
  await go("Começar em branco");
  await p
    .locator(".column-title")
    .fill("Uma coluna com um nome bem comprido para o teste");
  await p.locator(".column-title").press("Enter");
  await verify();
  await go("Novo item");
  await p.setViewportSize({ width, height: short ? 334 : 394 });
  await input("Nome do item").fill("Em tela baixa");
  await go("Concluir");
  await button("Em tela baixa").waitFor();
  await p.setViewportSize({ width: height, height: width });
  await verify();
  await go("Em tela baixa");
  await p.waitForSelector(".ProseMirror");
  await verify();
  await go("Voltar");
  await p.setViewportSize({ width, height });
  await verify();
  console.log(
    "ok toque, colunas, hierarquia, tipo, notas, busca, cópia, mover, voltar e rotação",
    width,
    height,
  );
  await c.close();
}
try {
  if (!process.env.PHONE_ONLY && !useWebKit) await desktop();
  if (!process.env.DESK_ONLY)
    for (let [w, h] of [
      [390, 844],
      [320, 620],
      [412, 915],
    ])
      await phone(w, h);
  assert.deepEqual(errors, []);
  console.log("OK");
} catch (err) {
  console.error(err);
  const p = browser.contexts().at(-1)?.pages().at(-1);
  if (p) {
    await p
      .screenshot({ path: "dist/test-artifacts/error.png", scale: "css", timeout: 3000 })
      .catch(() => {});
    console.log(
      (
        await p
          .locator("body")
          .innerText()
          .catch(() => "")
      ).slice(-450),
    );
  }
  throw err;
} finally {
  await browser.close();
  server.close();
}




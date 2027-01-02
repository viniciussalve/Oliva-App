import assert from "node:assert/strict";
import { openSampleBoard, launchChromium } from "./chromium.mjs";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";
import { readFile } from "node:fs/promises";
const browser = await launchChromium();
const context = await browser.newContext({
  viewport: { width: 1440, height: 900 },
  colorScheme: "light",
  offline: true,
});
const p = await context.newPage();
const url = pathToFileURL(resolve("dist/index.html")).href;
const errors = [];
p.on("pageerror", (e) => {
  console.error(e);
  errors.push(e);
});
p.setDefaultTimeout(9000);
const btn = (name) => p.getByRole("button", { name, exact: true });
const click = (name) => btn(name).click();
const visible = (sel) => p.locator(sel).first().waitFor();
const spaces = async () => {
  await click(/Opções do espaço$/);
  await p.locator("dialog").getByText("Espaços", { exact: true }).click();
  await visible(".space-grid");
};
const create = async (name) => {
  await click("Novo espaço");
  await p.locator(".folder-edit input").fill(name);
  await p.keyboard.press("Enter");
  await visible(".workspace-name");
};
const action = async (name, label) => {
  await btn(name).hover();
  await click("Opções de " + name);
  await p.getByRole("menuitem", { name: label, exact: true }).click();
};
const shot = async (name) => {
  await p.mouse.move(0, 0);
  await p.waitForTimeout(210);
  await p.screenshot({ path: "dist/test-artifacts/spaces-" + name + ".png" });
};
try {
  await openSampleBoard(p, url);
  await visible(".workspace-name");
  await p.evaluate(async () => {
    const db = await new Promise((r) => {
      const q = indexedDB.open("keyval-store");
      q.onsuccess = () => r(q.result);
    });
    const s = db.transaction("keyval", "readwrite").objectStore("keyval");
    const req = s.get("oliva-spaces-v2");
    req.onsuccess = () => {
      const key = "oliva-book:" + req.result.last,
        q = s.get(key);
      q.onsuccess = () => {
        const { book, selected, closed, active } = q.result;
        book.name = "Estúdio";
        s.put(
          { book, selected, closed, active, version: "old" },
          "oliva-space-v1",
        );
        s.delete(key);
        s.delete("oliva-spaces-v2");
      };
    };
    await new Promise((r) => (s.transaction.oncomplete = r));
  });
  await p.reload();
  await visible(".workspace-name");
  await p.reload();
  await spaces();
  assert.equal(await p.locator(".folder-open").count(), 1);
  await shot("first");
  await click("Novo espaço");
  await p.keyboard.press("Escape");
  assert.equal(await p.locator(".folder-open").count(), 1);
  await create("Pessoal");
  await btn("Pessoal · Opções do espaço").waitFor();
  await spaces();
  await action("Estúdio", "Duplicar");
  await visible('[title="Estúdio (cópia)"]');
  await action("Estúdio (cópia)", "Renomear");
  await p.locator(".folder-edit input").fill("Pesquisa visual");
  await p.keyboard.press("Enter");
  await visible('[title="Pesquisa visual"]');
  await action("Pesquisa visual", "Duplicar");
  await visible('[title="Pesquisa visual (cópia)"]');
  await shot("light");
  await p.emulateMedia({ colorScheme: "dark" });
  await p.reload();
  assert.equal(await p.locator(".workspace-name").innerText(), "Pessoal");
  await spaces();
  await shot("dark");
  await p.keyboard.press("Control+k");
  await p.keyboard.type("estudio");
  assert.equal(await p.locator(".folder-open").count(), 1);
  await p.keyboard.press("Escape");
  const download = p.waitForEvent("download");
  await action("Pesquisa visual", "Exportar");
  const exported = await download;
  assert.match(exported.suggestedFilename(), /^Oliva-Pesquisa visual-\d{4}-\d{2}-\d{2}\.json$/);
  const backup = JSON.parse(await readFile(await exported.path(), "utf8"));
  assert.equal(backup.name, "Pesquisa visual");
  await action("Pesquisa visual (cópia)", "Excluir");
  await click("Cancelar");
  await action("Pesquisa visual (cópia)", "Excluir");
  await click("Excluir espaço");
  await p.locator(".folder-open").nth(3).waitFor({ state: "detached" });
  for (const width of [1920, 1280, 1024, 760, 360, 280]) {
    await p.setViewportSize({ width, height: 690 });
    const box = await p.evaluate(() => {
      const scroll = document.querySelector(".space-scroll");
      const header = document
        .querySelector(".space-header")
        .getBoundingClientRect();
      const grid = document
        .querySelector(".space-grid")
        .getBoundingClientRect();
      const folder = document
        .querySelector(".space-folder")
        .getBoundingClientRect();
      return {
        overflow: scroll.scrollWidth > scroll.clientWidth,
        aligned:
          Math.abs(header.left - grid.left) <= 1 &&
          Math.abs(header.right - grid.right) <= 1,
        folderWidth: folder.width,
        gridWidth: grid.width,
      };
    });
    assert.equal(box.overflow, false);
    assert.equal(box.aligned, true);
    if (width >= 1024) assert(box.folderWidth < box.gridWidth / 2);
    if (width === 360) await shot("mobile");
  }
  await p.setViewportSize({ width: 1194, height: 850 });
  await click("Estúdio");
  await p
    .locator(".entry .node-name")
    .filter({ hasText: "Guia do estúdio" })
    .first()
    .dblclick();
  await p.locator(".ProseMirror").click();
  await p.keyboard.press("Control+End");
  await p.keyboard.insertText("Teste de prévia");
  await click("Fechar painel");
  await spaces();
  await p.locator(".front").filter({ hasText: "Teste de prévia" }).waitFor();
  assert.equal(
    await p.locator(".front").filter({ hasText: "Teste de prévia" }).count(),
    1,
  );
  await click("Estúdio");
  await p.reload();
  await spaces();
  await visible(".front");
  assert.equal(
    await p.locator(".front").filter({ hasText: "Teste de prévia" }).count(),
    1,
  );
  await click("Estúdio");
  const other = await p.context().newPage();
  await other.goto(url);
  await other.locator(".workspace-name").waitFor();
  await spaces();
  await action("Estúdio", "Renomear");
  await p.locator(".folder-edit input").fill("Estúdio principal");
  await p.keyboard.press("Enter");
  await visible('[title="Estúdio principal"]');
  await other
    .locator(".entry .node-name")
    .filter({ hasText: "Guia do estúdio" })
    .first()
    .dblclick();
  await other.locator(".save-alert").waitFor({ timeout: 5000 });
  await other.locator(".ProseMirror").click();
  await other.keyboard.press("Control+End");
  await other.keyboard.insertText("Nota pendente da segunda janela");
  await other.locator('.app[data-status="Não salvo"] .detail .save-alert').waitFor();
  assert(await other.locator(".save-alert").evaluate((button) =>
    button.getBoundingClientRect().bottom <=
      document.querySelector(".detail .path").getBoundingClientRect().top,
  ));
  const tryClosing = () => other.evaluate(() =>
    !dispatchEvent(new Event("beforeunload", { cancelable: true })),
  );
  assert(await tryClosing(), "The browser should warn before losing an unsaved note");
  // Exercise the desktop close flow against the same real IndexedDB conflict.
  await other.evaluate(() => {
    window.olivaDesktop = {};
    window.close = () => { window.didClose = true; };
  });
  assert(await tryClosing());
  const warning = other.getByRole("dialog", { name: "Alterações sem salvar" });
  await warning.waitFor();
  const emergency = other.waitForEvent("download");
  await warning.getByRole("button", { name: "Exportar backup" }).click();
  const copy = await emergency;
  assert.match(copy.suggestedFilename(), /^Oliva-Estúdio-\d{4}-\d{2}-\d{2}\.json$/);
  assert.match(await readFile(await copy.path(), "utf8"), /Nota pendente da segunda janela/);
  await warning.getByRole("button", { name: "Cancelar" }).click();
  assert(!await other.evaluate(() => window.didClose));
  await other.getByRole("button", { name: "Fechar painel" }).click();
  await other.locator(".workspace .save-alert").waitFor();
  assert(await other.locator(".workspace .save-alert").evaluate((button) =>
    button.getBoundingClientRect().top >=
      document.querySelector(".topbar").getBoundingClientRect().bottom,
  ));
  await other.locator(".workspace-name").click();
  await other.locator("dialog").getByText("Espaços", { exact: true }).click();
  await other.locator(".save-alert").waitFor();
  assert.equal(await other.locator(".space-grid").count(), 0);
  assert(await tryClosing());
  await warning.getByRole("button", { name: "Sair sem salvar" }).click();
  assert(await other.evaluate(() => window.didClose));
  assert(!await tryClosing());
  await other.close();
  await click("Estúdio principal");
  await p.reload();
  assert.equal(
    await p.locator(".workspace-name").innerText(),
    "Estúdio principal",
  );
  await spaces();
  for (const name of ["Pesquisa visual", "Estúdio principal", "Pessoal"]) {
    await action(name, "Excluir");
    await click("Excluir espaço");
    // The whole grid is inert during the write, so a role lookup alone
    // can report that the button disappeared before IndexedDB commits.
    await p.locator(".space-scroll:not([inert])").waitFor();
    await btn(name).waitFor({ state: "detached" });
  }
  await p.reload();
  await visible(".space-empty");
  await create("Recomeço");
  await p.reload();
  assert.equal(await p.locator(".workspace-name").innerText(), "Recomeço");
  console.log("OK conflito entre janelas, último espaço excluído e recriação");
  assert.deepEqual(errors, []);
  console.log(
    "OK migração, criação, edição, busca, duplicação, exclusão, backup, prévias, temas, dimensões e persistência",
  );
} catch (e) {
  console.log((await p.locator("body").innerText()).slice(0, 350));
  await shot("failure").catch(()=>{});
  throw e;
} finally {
  await browser.close();
}


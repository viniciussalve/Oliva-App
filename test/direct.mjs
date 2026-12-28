import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import { checkVisibleIcons } from "./icons.mjs";
const browser = await chromium.launch({ channel: "msedge", headless: true });
try {
  const p = await browser.newPage({
    viewport: { width: 1158, height: 947 },
    offline: true,
  });
  p.setDefaultTimeout(4500);
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  await p.goto(new URL("../dist/index.html", import.meta.url).href);
  const btn = (name) => p.getByRole("button", { name, exact: true });
  const field = p.getByLabel("Nome do item", { exact: true });
  const add = btn("Adicionar item").last();
  const shot = (name) =>
    p.screenshot({ path: "../" + name + ".png", animations: "disabled" });
  const type = (name) => p.getByRole("menuitemradio", { name, exact: true });
  await add.click();
  assert.equal(await p.locator("dialog.sheet").count(), 0);
  assert.equal(await field.inputValue(), "");
  assert(await field.evaluate((el) => document.activeElement === el));
  await shot("draft");
  await p.keyboard.press("Escape");
  assert.equal(await btn("Sem título").count(), 0);
  await btn("Alterar tipo de MASP").click();
  await type("Palavra").click();
  await p.locator(".detail").waitFor({state:"detached"});
  await btn("MASP").dblclick();
  await btn("Alterar tipo · Palavra").click();
  await type("Local").click();
  await btn("Alterar tipo · Local").click();
  await checkVisibleIcons(p);
  await shot("type-menu");
  await p.keyboard.press("Escape");
  await shot("masp");
  await field.fill("Museu");
  await field.press("Enter");
  assert(
    await p
      .locator(".ProseMirror")
      .evaluate((el) => el === document.activeElement),
  );
  await btn("Duplicar item").click();
  assert.equal(await btn("Museu").count(), 2);
  await btn("Fechar painel").click();
  await add.click();
  await p.keyboard.type("Nova ideia");
  assert.equal(await field.inputValue(), "Nova ideia");
  await btn("Novo").click();
  assert.equal(await field.inputValue(), "");
  await field.fill("Outra ideia");
  await btn("Fechar painel").click();
  await p.waitForFunction(
    () => document.querySelector(".app").dataset.status === "Salvo",
  );
  await p.reload();
  await btn("Outra ideia").waitFor();
  assert.equal(await btn("Nova ideia").count(), 1);
  assert.deepEqual(errors, []);
  console.log(
    "OK criação direta, foco, descarte, renomeação, tipo na árvore e painel, cópia, subitem e recarga",
  );
} finally {
  await browser.close();
}

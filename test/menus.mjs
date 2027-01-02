import assert from "node:assert/strict";
import { launchChromium } from "./chromium.mjs";
import { checkVisibleIcons } from "./icons.mjs";
const browser = await launchChromium();
try {
  const p = await browser.newPage({
    viewport: { width: 1179, height: 947 },
    deviceScaleFactor: 1,
  });
  const errors = [];
  p.on("pageerror", (err) => errors.push(err.message));
  p.setDefaultTimeout(3500);
  await p.goto(new URL("../dist/index.html", import.meta.url).href);
  const button = (name) => p.getByRole("button", { name, exact: true });
  const menu = p.getByRole("menu");
  const command = (name) => menu.getByRole("menuitem", { name, exact: true });
  const hidden = () => menu.waitFor({ state: "detached" });
  const screenshot = (name) =>
    p.screenshot({ path: "dist/test-artifacts/" + name + ".png", animations: "disabled" });
  const brief = button("Briefing");
  const column = button("Opções da coluna Referências");
  const panel = p.locator(".detail");
  const rect = async (node) =>
    node.evaluate((el) => el.getBoundingClientRect().toJSON());
  async function check(anchor, name, above = false) {
    await menu.waitFor();
    await menu.evaluate((el) =>
      Promise.all(el.getAnimations().map((a) => a.finished)),
    );
    await checkVisibleIcons(p);
    assert.equal(await menu.getAttribute("aria-label"), name);
    assert.equal(await p.locator("dialog[open]").count(), 0);
    const a = await rect(anchor),
      m = await rect(menu);
    const { width, height } = p.viewportSize();
    assert(
      m.left >= 8 &&
        m.right <= width - 8 &&
        m.top >= 8 &&
        m.bottom <= height - 8,
      JSON.stringify(m),
    );
    assert.equal(above ? a.top - m.bottom : m.top - a.bottom, 4);
    assert(m.right >= a.left && m.left <= a.right);
  }
  await panel.waitFor({ state: "detached" });
  await p.evaluate(() => document.fonts.ready);
  await button("Hierarquia visual").dblclick();
  await hidden();
  await p.locator(".rich.empty .ProseMirror").waitFor();
  await panel.evaluate((el) =>
    Promise.all(el.getAnimations().map((a) => a.finished)),
  );
  await p.locator(".board").evaluate((el) => (el.scrollLeft = el.scrollWidth));
  await p.mouse.move(20, 32);
  await checkVisibleIcons(p);
  const emptyNote = p.locator(".rich.empty");
  const editor = emptyNote.locator(".ProseMirror");
  const lineHeight = await editor.evaluate((el) =>
    parseFloat(getComputedStyle(el).lineHeight),
  );
  assert(Math.abs((await rect(emptyNote)).height - lineHeight - 15) < 0.1);
  await editor.click();
  await button("Ferramentas da nota").click();
  assert.equal((await rect(p.locator(".ol-toolbar"))).height, 30);
  assert.equal((await rect(p.locator(".ol-toolbar"))).width, 269);
  assert.equal(
    (await rect(button("Alterar tipo de MASP").locator("svg"))).width,
    20,
  );
  assert.equal(
    (await rect(button("Alterar tipo de Lina Bo Bardi").locator(".avatar")))
      .width,
    22,
  );
  await screenshot("references");
  await button("Fechar painel").click();
  await panel.waitFor({ state: "detached" });
  await column.click();
  await check(column, "Referências");
  assert.doesNotMatch(await menu.innerText(), /Esquerda|Direita|Mover/);
  await screenshot("column-menu");
  await column.click();
  await hidden();
  const row = brief.locator("..");
  await brief.dblclick();
  await hidden();
  assert.equal(await p.locator(".who textarea").inputValue(), "Briefing");
  await button("Fechar painel").click();
  await brief.click({ button: "right" });
  assert.doesNotMatch(await menu.innerText(), /Mover|Subir|Descer/);
  await check(row, "Briefing");
  await panel.waitFor({ state: "detached" });
  await screenshot("item-menu");
  await p.keyboard.press("ArrowDown");
  assert(
    await command("Adicionar subitem").evaluate(
      (el) => el === document.activeElement,
    ),
  );
  await p.keyboard.press("Escape");
  await hidden();
  assert(await brief.evaluate((el) => el === document.activeElement));
  await brief.dblclick();
  await hidden();
  assert.equal(await p.locator(".who textarea").inputValue(), "Briefing");
  await button("Alterar tipo · Arquivo").click();
  await check(button("Alterar tipo · Arquivo"), "Tipo do item");
  assert(
    await menu
      .locator('[aria-checked="true"]')
      .evaluate((el) => el === document.activeElement),
  );
  await p.keyboard.press("Escape");
  await hidden();
  assert(await panel.isVisible());
  await button("Fechar painel").click();
  await button("Novo site").click({ button: "right" });
  await check(button("Novo site").locator(".."), "Novo site");
  await p.mouse.click(932, 710);
  await hidden();
  await button("Recolher Novo site").click();
  assert.equal(await brief.count(), 0);
  await hidden();
  await button("Expandir Novo site").click();
  await brief.evaluate((el) =>
    Promise.all(
      el
        .closest(".branch")
        .getAnimations()
        .map((a) => a.finished),
    ),
  );
  await brief.click({ button: "right" });
  await check(row, "Briefing");
  await p.keyboard.press("F2");
  await p.getByRole("dialog", { name: "Renomear item" }).waitFor();
  await p.keyboard.press("Escape");
  await brief.dblclick();
  await hidden();
  assert.equal(await p.locator(".who textarea").inputValue(), "Briefing");
  await button("Fechar painel").click();
  await brief.press("Enter");
  assert.equal(await p.locator(".who textarea").inputValue(), "Briefing");
  await button("Fechar painel").click();
  await p.setViewportSize({ width: 800, height: 510 });
  const last = button("Guia do estúdio");
  await last.scrollIntoViewIfNeeded();
  await last.click({ button: "right" });
  await check(last.locator(".."), "Guia do estúdio", true);
  await p
    .locator(".scroll-tree")
    .first()
    .evaluate((el) => (el.scrollTop = 0));
  await hidden();
  await p.locator(".board").evaluate((el) => (el.scrollLeft = el.scrollWidth));
  await column.click();
  await check(column, "Referências");
  // A scroll event may arrive after the menu measured the new position.
  await p.locator(".board").evaluate((el) => el.dispatchEvent(new Event("scroll")));
  await command("Renomear").waitFor();
  await p.locator(".board").evaluate((el) => (el.scrollLeft = 0));
  await hidden();
  await p.setViewportSize({ width: 800, height: 340 });
  await brief.click({ button: "right" });
  await check(row, "Briefing", true);
  await p.keyboard.press("End");
  assert(
    await command("Excluir item").evaluate(
      (el) => el === document.activeElement,
    ),
  );
  await p.keyboard.press("Escape");
  await hidden();
  await button(/Opções do espaço$/).click();
  await button("Gerenciar colunas").click();
  await button("Gerenciar Projetos").click();
  await menu.waitFor();
  assert.equal(await menu.getAttribute("aria-label"), "Projetos");
  await p.keyboard.press("Escape");
  await hidden();
  assert.deepEqual(errors, []);
  console.log(
    "OK menus flutuantes, cliques esquerdo e direito, clique duplo, teclado, scroll e bordas",
  );
} finally {
  await browser.close();
}

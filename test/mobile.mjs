import assert from "node:assert/strict";
import { launchChromium, openSampleBoard } from "./chromium.mjs";

const browser = await launchChromium();
const errors = [];
const button = (root, name) => root.getByRole("button", { name, exact: true });

async function checkPhone(width, height, reduced) {
  const page = await browser.newPage({
    viewport: { width, height }, hasTouch: true, isMobile: true, offline: true,
    colorScheme: reduced ? "dark" : "light",
    reducedMotion: reduced ? "reduce" : "no-preference",
  });
  page.on("pageerror", (err) => errors.push(err.message));
  page.setDefaultTimeout(4200);
  const client = await page.context().newCDPSession(page);
  const touch = (type, point) => client.send("Input.dispatchTouchEvent", {
    type, touchPoints: point ? [point] : [],
  });
  const tap = name => button(page, name).tap();
  const active = page.locator(".tabstrip [aria-current]");
  const list = page.locator(".scroll-tree");
  const marker = page.locator(".column-indicator");
  const assertColumn = async name => {
    await page.getByRole("region", { name, exact: true }).waitFor();
    assert.equal(await active.innerText(), name);
    assert.equal(await page.locator(".detail").count(), 0);
    await page.waitForFunction(() => {
      const tab = document.querySelector(".tabstrip [aria-current]");
      const line = document.querySelector(".column-indicator");
      const a = tab.getBoundingClientRect(), b = line.getBoundingClientRect();
      return Math.abs(a.left + a.width/2 - b.left - b.width/2) < 1 &&
        b.left >= 0 && b.right <= innerWidth + 1 && !line.getAnimations().length;
    });
    assert.equal(await list.evaluate(el => el.style.translate), "");
  };
  const swipe = async (dx, { cancel = false, start, checkDrag } = {}) => {
    const rect = await list.boundingBox();
    const x = start ?? Math.round(width * 0.6);
    const y = Math.round(rect.y + 128);
    await touch("touchStart", { x, y });
    for (const fraction of [0.25, 0.5, 1])
      await touch("touchMove", { x: x + dx * fraction, y });
    if (checkDrag) await checkDrag();
    await touch(cancel ? "touchCancel" : "touchEnd");
  };
  await openSampleBoard(page);
  await assertColumn("Estúdio");
  const left = (await marker.boundingBox()).x;
  await swipe(-32, { checkDrag: async () => {
    const moved = await list.evaluate(el => !!el.style.translate);
    assert.equal(moved, !reduced);
    assert.equal((await marker.boundingBox()).x > left, !reduced);
  }});
  await assertColumn("Estúdio");
  await swipe(-96, { cancel: true });
  await assertColumn("Estúdio");
  await swipe(-96, { start: width - 12 });
  await assertColumn("Estúdio");
  await swipe(-96);
  await assertColumn("Projetos");
  await swipe(-96);
  await assertColumn("Referências");
  await swipe(-96);
  await assertColumn("Referências");
  await swipe(96);
  await assertColumn("Projetos");

  await active.press("Home");
  await assertColumn("Estúdio");
  await active.press("ArrowRight");
  assert(await active.evaluate(el => el.matches(":focus-visible") && getComputedStyle(el).outlineStyle !== "none"));
  await assertColumn("Projetos");
  await active.press("End");
  await assertColumn("Referências");
  await tap("Estúdio");
  await assertColumn("Estúdio");
  const { y } = await list.boundingBox();
  const x = Math.round(width * 0.6);
  await touch("touchStart", { x, y: y + 200 });
  for (const delta of [24, 64, 128]) await touch("touchMove", { x: x - 8, y: y + 200 - delta });
  await touch("touchEnd");
  await page.waitForFunction(() => document.querySelector(".scroll-tree").scrollTop > 0);
  await assertColumn("Estúdio");
  await list.evaluate(el => { el.scrollTop = el.scrollHeight; });
  const last = await page.locator(".entry").last().boundingBox();
  assert(last.y + last.height <= (await page.locator(".dock").boundingBox()).y);
  await list.evaluate(el => { el.scrollTop = 0; });

  await tap("Ações de Design");
  await tap("Fixar");
  await page.locator(".entry [data-pinned]").waitFor();
  await page.locator(".workspace-name").tap();
  await tap("Desfazer");
  await page.locator("[data-pinned]").waitFor({ state: "detached" });
  await tap("Design");
  await tap("Opções do item");
  const dialog = page.getByRole("dialog");
  await button(dialog, "Próximo item").tap();
  assert.equal(await page.getByLabel("Nome do item", { exact: true }).inputValue(), "Marina Lopes");
  await tap("Opções do item");
  await button(dialog, "Item anterior").tap();
  assert.equal(await page.getByLabel("Nome do item", { exact: true }).inputValue(), "Design");
  await tap("Voltar");
  await tap("Todos os espaços");
  await button(page, "Novo espaço").waitFor();
  await page.setViewportSize({ width: height, height: width });
  await page.locator(".mobile .space-controls").waitFor();
  const folder = await page.locator(".space-grid .space-folder").first().boundingBox();
  const controls = await page.locator(".space-controls").boundingBox();
  assert(folder.y + folder.height <= controls.y, "The first space should fit above search in landscape");
  await tap("Novo espaço");
  const save = await button(page, "Criar").boundingBox();
  assert(save.y + save.height <= width);
  await tap("Cancelar");
  const search = page.getByRole("textbox", { name: "Buscar espaços" });
  await search.fill("inexistente");
  await page.getByText("Nenhum espaço encontrado").waitFor();
  await button(page.getByRole("search"), "Limpar busca").tap();
  await page.setViewportSize({ width, height });
  await tap("Opções de Meu espaço");
  await button(dialog, "Renomear").waitFor();
  await tap("Fechar janela");
  await tap("Voltar para Meu espaço");
  await assertColumn("Estúdio");
  await page.setViewportSize({ width: height, height: width });
  await tap("Nova coluna");
  await tap("Começar em branco");
  const name = "Planejamento da biblioteca municipal";
  const input = page.locator(".column-title");
  await input.fill(name);
  await input.press("Enter");
  await page.locator(".template-drawer").waitFor({ state: "detached" });
  await assertColumn(name);
  await page.setViewportSize({ width, height });
  await assertColumn(name);
  await page.close();
  console.log("OK navegação móvel, gestos, teclado, editor e espaços", width);
}

try {
  await checkPhone(390, 844, false);
  await checkPhone(320, 568, true);
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}

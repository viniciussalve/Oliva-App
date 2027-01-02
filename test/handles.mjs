import assert from "node:assert/strict";
import { launchChromium } from "./chromium.mjs";
const browser = await launchChromium();
const errors = [];
async function setup(touch = false) {
  const page = await browser.newPage({
    viewport: touch
      ? { width: 390, height: 844 }
      : { width: 1179, height: 947 },
    hasTouch: touch,
    isMobile: touch,
  });
  page.on("pageerror", (error) => errors.push(error.message));
  page.setDefaultTimeout(3000);
  await page.goto(new URL("../dist/index.html", import.meta.url).href);
  await page.waitForSelector(".entry .node-name");
  const btn = (name) => page.getByRole("button", { name, exact: true });
  const hint = (name) => row(name).locator(".row-type");
  const col = (name) =>
    page.getByRole("region", { name, exact: true }).locator("header h2");
  const names = () => page.locator(".card > header h2").allInnerTexts();
  const row = (name) => btn(name).locator("..");
  const menu = page.getByRole("menu");
  const center = async (node, fraction = 0.5) => {
    const r = await node.boundingBox();
    assert(r, "Elemento de movimento ausente");
    return { x: r.x + r.width / 2, y: r.y + r.height * fraction };
  };
  async function dragStart(from, to, fraction = 0.5) {
    const a = await center(from),
      b = await center(to, fraction);
    await page.mouse.move(a.x, a.y);
    await page.mouse.down();
    await page.mouse.move(b.x, b.y, { steps: 6 });
    await page.locator(".move-preview").waitFor();
  }
  const end = async () => {
    await page.mouse.up();
    await page.locator(".move-preview").waitFor({ state: "detached" });
    assert.equal(
      await page.locator("[data-drop],[data-dragging],.is-moving").count(),
      0,
    );
    assert.equal(await menu.count(), 0);
  };
  return { page, btn, hint, col, names, row, menu, center, dragStart, end };
}
async function desktop() {
  const {
    page: p,
    btn,
    hint,
    col,
    names,
    row,
    menu,
    dragStart,
    end,
  } = await setup();
  assert.equal(await p.locator(".detail").count(), 0);
  assert.equal(await p.locator(".drag-hint,.grip-icon").count(),0);
  for (const node of [btn("Briefing"), col("Projetos")]) {
    assert.equal(await node.evaluate(el=>getComputedStyle(el).cursor),"grab");
  }
  assert.equal(
    await p.locator("button .grip-icon,button.move-handle").count(),
    0,
  );
  assert.equal(
    await p
      .getByRole("button", { name: /^(Mover|Ações de |Subir|Descer)/ })
      .count(),
    0,
  );
  await btn("Briefing").dblclick();
  assert.equal(await menu.count(), 0);
  assert.equal(await p.locator(".who textarea").inputValue(), "Briefing");
  await btn("Fechar painel").click();
  await col("Projetos").click();
  assert.equal(await menu.count(), 0);
  await dragStart(col("Estúdio"), btn("Ritmo"));
  assert.equal(
    await p.locator(".card[data-drop=right]").getAttribute("aria-label"),
    "Referências",
  );
  const marker = await p
    .locator(".card[data-drop=right] > header")
    .evaluate((header) => {
      const style = getComputedStyle(header, "::after");
      return [style.width, style.right, style.backgroundColor];
    });
  assert.deepEqual(marker, ["3px", "0px", "rgb(76, 96, 47)"]);
  await p.screenshot({ path: "dist/test-artifacts/move-column.png" });
  await end();
  assert.deepEqual(await names(), ["Projetos", "Referências", "Estúdio"]);
  await btn("Desfazer").click();
  await dragStart(col("Estúdio"), btn("Ritmo"));
  const gapX = await p
    .locator(".card")
    .nth(1)
    .evaluate((el) => el.getBoundingClientRect().right + 6);
  await p.mouse.move(gapX, 150);
  await end();
  assert.deepEqual(await names(), ["Projetos", "Estúdio", "Referências"]);
  await btn("Desfazer").click();
  await dragStart(btn("Novo site"), btn("Briefing"));
  assert.equal(await p.locator("[data-drop]").count(), 0);
  await end();
  await dragStart(btn("Briefing"), btn("Design"));
  assert.equal(await row("Design").getAttribute("data-drop"), "inside");
  await p.screenshot({ path: "dist/test-artifacts/move-item.png" });
  await p.keyboard.press("Escape");
  await end();
  await dragStart(btn("Briefing"), btn("Protótipo"), 0.9);
  assert.equal(await row("Protótipo").getAttribute("data-drop"), "after");
  await end();
  assert.equal(await p.locator(".detail").count(), 0);
  const lines = await p
    .locator(".card")
    .nth(1)
    .locator(".node-name")
    .allInnerTexts();
  assert(lines.indexOf("Protótipo") + 1 === lines.indexOf("Briefing"));
  await btn("Design").dblclick();
  await p
    .locator(".detail")
    .evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished)));
  await dragStart(
    btn("Alterar tipo de Briefing").locator(".symbol"),
    btn("Encontros"),
  );
  await end();
  assert.equal(await p.locator(".who textarea").inputValue(), "Design");
  const subitem = (name) =>
    p.locator(".structure").getByRole("button", { name, exact: true });
  await subitem("Clara Dias").click({ button: "right" });
  assert.equal(await menu.getAttribute("aria-label"), "Clara Dias");
  await dragStart(subitem("Clara Dias"), subitem("Marina Lopes"), 0.1);
  assert.equal(await menu.count(), 0);
  await end();
  assert.equal(
    await p.locator(".structure .ol-row-content").first().innerText(),
    "Clara Dias",
  );
  await dragStart(subitem("Clara Dias"), btn("Encontros"));
  await end();
  assert.equal(await subitem("Clara Dias").count(), 0);
  await dragStart(btn("Clara Dias"), subitem("Marina Lopes"), 0.1);
  await end();
  assert.equal(
    await p.locator(".structure .ol-row-content").first().innerText(),
    "Clara Dias",
  );
  await subitem("Clara Dias").click();
  assert.equal(await p.locator(".who textarea").inputValue(), "Clara Dias");
  assert.equal(await menu.count(), 0);
  assert.equal(
    await p
      .locator(".card")
      .first()
      .getByRole("button", { name: "Briefing", exact: true })
      .count(),
    1,
  );
  await btn("Fechar painel").click();
  await btn(/Opções do espaço$/).click();
  await btn("Gerenciar colunas").click();
  const sheet = p.getByRole("dialog");
  await dragStart(
    sheet.getByRole("button", { name: "Referências", exact: true }),
    sheet.getByRole("button", { name: "Estúdio", exact: true }),
  );
  await end();
  assert.deepEqual(await names(), ["Referências", "Estúdio", "Projetos"]);
  await p.waitForFunction(
    () => document.querySelector(".app").dataset.status === "Salvo",
  );
  await p.reload();
  await p.waitForSelector(".entry .node-name");
  assert.deepEqual(await names(), ["Referências", "Estúdio", "Projetos"]);
  console.log(
    "OK arraste direto, painel estável, cancelamento, destinos, ordem de itens e colunas, desfazer e persistência",
  );
}
async function mobile() {
  const { page: p, btn, hint, col, center } = await setup(true);
  const client = await p.context().newCDPSession(p);
  const touch = async (type, point) =>
    client.send("Input.dispatchTouchEvent", {
      type,
      touchPoints: point ? [point] : [],
    });
  async function drag(from, to, fraction) {
    const a = await center(from),
      b = await center(to, fraction);
    await touch("touchStart", a);
    await touch("touchMove", { x: a.x - 12, y: a.y });
    await touch("touchMove", b);
    await p.locator("[data-drop]").waitFor();
    await touch("touchEnd");
    await p.locator(".move-preview").waitFor({ state: "detached" });
    assert.equal(await p.locator("dialog[open]").count(), 0);
  }
  assert.equal(
    await p.locator("button .grip-icon,button.move-handle").count(),
    0,
  );
  await btn("Ações de Design").tap();
  assert.doesNotMatch(
    await p.getByRole("dialog").innerText(),
    /Mover|Subir|Descer/,
  );
  await btn("Fechar janela").tap();
  await drag(hint("Marina Lopes"), btn("Clara Dias"), 0.9);
  const lines = await p.locator(".node-name > span:last-child").allInnerTexts();
  assert.equal(lines.indexOf("Marina Lopes"), lines.indexOf("Clara Dias") + 1);
  await drag(hint("Marketing"), btn("Projetos"));
  await p
    .getByRole("region", { name: "Projetos" })
    .getByRole("button", { name: "Marketing", exact: true })
    .waitFor();
  assert.equal(
    await p.locator("[data-tab-col].current").innerText(),
    "Projetos",
  );
  await drag(col("Projetos"), btn("Estúdio"));
  assert.equal(
    await p.locator("[data-tab-col]").first().innerText(),
    "Projetos",
  );
  console.log(
    "OK toque emulado, ícone do item, ordenação e movimento entre abas",
  );
}
try {
  await desktop();
  await mobile();
  assert.deepEqual(errors, []);
} catch (error) {
  console.error(errors);
  await browser
    .contexts()
    .at(-1)
    ?.pages()[0]
    ?.screenshot({ path: "dist/test-artifacts/handles-failure.png" });
  throw error;
} finally {
  await browser.close();
}

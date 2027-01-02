import assert from "node:assert/strict";
import { launchChromium } from "./chromium.mjs";
import { checkVisibleIcons } from "./icons.mjs";

const browser = await launchChromium();
const p = await browser.newPage({
  viewport: { width: 1194, height: 947 },
  offline: true,
  reducedMotion: "no-preference",
});
const errors = [];
p.on("pageerror", (e) => errors.push(e.message));
p.on("console", (m) => {
  if (m.type() === "error") errors.push(m.text());
});
p.setDefaultTimeout(4000);
const button = (name, root = p) =>
  root.getByRole("button", { name, exact: true });
const menu = (name) => p.getByRole("menuitem", { name, exact: true });
const board = p.locator(".board");
const detail = p.locator(".detail");
const diagram = p.locator(".branch-map > svg.pele-flowchart");
const snapshot = (name) =>
  p.screenshot({ path: "dist/test-artifacts/" + name + ".png", animations: "disabled" });
const settle = () =>
  p.evaluate(() =>
    Promise.all(
      document.getAnimations().map((a) => a.finished.catch(() => {})),
    ),
  );
const geometry = () =>
  board.evaluate((el) => [
    el.clientWidth,
    el.scrollLeft,
    ...[...el.querySelectorAll(".card")].map(
      (c) => c.getBoundingClientRect().x,
    ),
  ]);
const waitMotion = () =>
  p.evaluate(() => new Promise((resolve) => requestAnimationFrame(resolve)));
try {
  await p.goto(new URL("../dist/index.html", import.meta.url).href);
  await p.locator(".entry").first().waitFor();
  await p.evaluate(() => document.fonts.ready);
  assert.equal(await p.locator(".card > footer").count(), 0);
  assert.equal(
    await p
      .locator(
        '.card > header button[aria-label="Adicionar item"] > svg[data-slot=icon]',
      )
      .count(),
    3,
  );
  assert.deepEqual(
    await p.locator(".search kbd").evaluate((el) => {
      const c = getComputedStyle(el);
      return [c.backgroundColor, c.boxShadow, c.borderWidth, c.padding];
    }),
    ["rgb(255, 255, 255)", "rgba(21, 25, 21, 0.08) 0px 1px 2px 0px", "0px", "2px 4px"],
  );
  await snapshot("board");
  const initial = await geometry();
  await p.evaluate(() => {
    window.entered = [];
    document.addEventListener("animationstart", (e) =>
      window.entered.push(e.animationName),
    );
  });
  await button("Lugares").dblclick();
  await diagram.waitFor();
  assert(await detail.evaluate(el=>el.getAnimations().some(a=>a.effect.getKeyframes().length===41)));
  await settle();
  assert.deepEqual(await geometry(), initial);
  assert.equal(
    await p
      .locator(".panel-shade")
      .evaluate(
        (el) =>
          el.offsetWidth === innerWidth && el.offsetHeight === innerHeight,
      ),
    true,
  );
  assert.equal(
    await detail.evaluate((el) => el.getBoundingClientRect().right),
    1194,
  );
  assert.equal(await diagram.locator(".pele-node").count(), 3);
  assert.equal(await diagram.locator(".pele-edge").count(), 2);
  assert.equal(
    await p.locator(".map-frame + .ol-list [data-node]").count(),
    2,
  );
  await checkVisibleIcons(p);
  await snapshot("places");
  await button("Estrutura").click();
  assert.equal(await diagram.count(), 0);
  await button("Estrutura").click();
  await diagram.getByRole("link", { name: "Abrir MASP" }).click();
  assert.equal(await detail.locator("h1 textarea").inputValue(), "MASP");
  assert.equal(await diagram.count(), 0);
  await p.locator(".ProseMirror").click();
  await p.keyboard.press("Escape");
  await detail.waitFor({ state: "detached" });
  assert.deepEqual(await geometry(), initial);
  await button("Novo site").dblclick();
  await diagram.waitFor();
  await settle();
  await snapshot("projects");
  assert((await diagram.locator(".pele-node").count()) > 5);
  assert(
    await p
      .locator(".branch-map")
      .evaluate(
        (n) =>
          n.scrollWidth <= n.clientWidth + 1 &&
          n.scrollHeight <= n.clientHeight + 1,
      ),
  );
  await p.mouse.click(945 - 320, 760);
  await detail.waitFor({ state: "detached" });
  await p.setViewportSize({ width: 825, height: 650 });
  await board.evaluate((el) => (el.scrollLeft = el.querySelector(".card").offsetWidth+13));
  await waitMotion();
  const scrolled = await geometry();
  await button("Lugares").dblclick();
  await settle();
  assert.deepEqual(await geometry(), scrolled);
  await p.keyboard.press("Escape");
  await detail.waitFor({ state: "detached" });
  assert.deepEqual(await geometry(), scrolled);
  const parent = p.locator(".card").nth(1);
  const before = await parent.elementHandle();
  await p.evaluate(() => {
    window.effects = [];
    const animate = Element.prototype.animate;
    Element.prototype.animate = function (frames, ...args) {
      const a = animate.call(this, frames, ...args);
      window.effects.push([
        this.className,
        frames[0].opacity,
        frames.at(-1).opacity,
      ]);
      return a;
    };
    window.entered = [];
  });
  await button("Exposição").click({ button: "right" });
  await menu("Duplicar item").click();
  assert.equal(await button("Exposição").count(), 2);
  assert.equal(await detail.count(), 0);
  assert.equal(await before.evaluate((el) => el.isConnected), true);
  assert.deepEqual(await geometry(), scrolled);
  assert.equal(
    await p.evaluate(() =>
      entered.some((name) => name === "panel-in" || name === "shade-in"),
    ),
    false,
  );
  const inserted = () =>
    p.evaluate(() =>
      effects.some(
        ([name, a, b]) => name.includes("entry") && a === 0 && b === 1,
      ),
    );
  assert(await inserted());
  await settle();
  await button("Exposição").last().evaluate(el => el.scrollIntoView({block:"center",inline:"nearest"}));
  await settle();
  await button("Exposição").last().click({ button: "right" });
  await menu("Excluir item").click();
  await button("Excluir", p.locator("dialog")).click();
  await settle();
  assert.equal(await button("Exposição").count(), 1);
  assert(
    await p.evaluate(() =>
      effects.some(([name, , end]) => name.includes("entry") && end === 0),
    ),
  );
  await p.evaluate(() => (window.effects = []));
  await button("Adicionar item", parent).click();
  const title = 'Termos <b> & "A" [1]';
  await p.locator(".who textarea").evaluate((el, value) => {
    const data = new DataTransfer();
    data.setData("text/plain", value);
    el.dispatchEvent(
      new ClipboardEvent("paste", { bubbles: true, clipboardData: data }),
    );
  }, title + "\n  Sol\n  Sol\n  Fim");
  await button("Fechar painel").click();
  assert(await inserted());
  await button(title).dblclick();
  await diagram.waitFor();
  assert.equal(await diagram.locator(".pele-node").count(), 4);
  assert.equal(
    await diagram.locator("a,image,foreignObject,script").count(),
    0,
  );
  assert.equal(
    await diagram.locator(".pele-node").first().locator("title").textContent(),
    title,
  );
  assert.equal(
    await diagram.locator('.pele-node[aria-label="Abrir Sol"]').count(),
    2,
  );
  await p.keyboard.press("Escape");
  await button("Recolher Exposição").click();
  await settle();
  await button("Exposição").click({ button: "right" });
  await menu("Duplicar item").click();
  await settle();
  assert.equal(await button("Expandir Exposição").count(), 2);
  assert.equal(await button("Galeria Central").count(), 0);
  await button("Adicionar item", parent).click();
  const longTree = [
    "Arquivo grande",
    ...Array.from({ length: 85 }, (_, i) => "  Entrada " + i),
  ];
  await p.locator(".who textarea").evaluate((el, value) => {
    const data = new DataTransfer();
    data.setData("text/plain", value);
    el.dispatchEvent(
      new ClipboardEvent("paste", { bubbles: true, clipboardData: data }),
    );
  }, longTree.join("\n"));
  await button("Fechar painel").click();
  await button("Arquivo grande").dblclick();
  await diagram.waitFor();
  await settle();
  assert.equal(await diagram.locator(".pele-node").count(), 34);
  assert.equal(await p.locator(".ol-list [data-node]").count(), 85);
  assert(
    await diagram.locator('[data-id="n0"]').evaluate((n) => {
      const root = n.getBoundingClientRect(),
        view = n.closest(".branch-map").getBoundingClientRect();
      return root.top >= view.top && root.bottom <= view.bottom;
    }),
  );
  await p.keyboard.press("Escape");
  assert(
    await button("Arquivo grande").evaluate(
      (el) => el === document.activeElement,
    ),
  );
  await button("Briefing").scrollIntoViewIfNeeded();
  await waitMotion();
  await p.emulateMedia({ reducedMotion: "reduce" });
  await waitMotion();
  await p.evaluate(() => {
    window.entered = [];
    window.effects = [];
  });
  await button("Briefing").click({ button: "right" });
  await menu("Duplicar item").click();
  await button("Lugares").dblclick();
  await diagram.waitFor();
  assert.deepEqual(await p.evaluate(() => [window.effects, window.entered]), [
    [],
    [],
  ]);
  assert.deepEqual(errors, []);
  console.log(
    "OK quadro estável, painel sobreposto, diagrama Pele offline, navegação, nomes repetidos, animações locais e movimento reduzido",
  );
} finally {
  await browser.close();
}

import assert from "node:assert/strict";
import { openSampleBoard, launchChromium, selectNote } from "./chromium.mjs";
import { generateClipPath } from "@lisse/core/path";
import { checkVisibleIcons } from "./icons.mjs";

const browser = await launchChromium();
const errors = [];
async function run(mobile) {
  const p = await browser.newPage({
    viewport: mobile
      ? { width: 390, height: 844 }
      : { width: 1440, height: 900 },
    hasTouch: mobile,
    isMobile: mobile,
    offline: true,
    reducedMotion: "reduce",
  });
  const button = (name) => p.getByRole("button", { name, exact: true });
  p.setDefaultTimeout(4000);
  p.on("pageerror", (err) => errors.push(err.message));
  p.on("request", (r) => {
    if (/^https?:/.test(r.url())) errors.push(r.url());
  });
  await openSampleBoard(p);
  await p.waitForSelector(".entry");
  await p.evaluate(() => document.fonts.ready);
  async function check(
    selector,
    radius,
    inset = 0,
    topOnly = false,
    smoothing = 0.6,
  ) {
    const node = p.locator(selector).first();
    await node.waitFor();
    const state = await node.evaluate(async (el) => {
      await new Promise((f) =>
        requestAnimationFrame(() => requestAnimationFrame(f)),
      );
      const css = getComputedStyle(el),
        shape = getComputedStyle(el, "::after");
      const { width, height } = el.getBoundingClientRect();
      return {
        radius: parseFloat(css.borderTopLeftRadius),
        width,
        height,
        path: css.clipPath === "none" ? shape.clipPath : css.clipPath,
      };
    });
    assert.equal(state.radius, radius, selector);
    const r = radius - inset;
    const corner = { radius: r, smoothing, preserveSmoothing: false };
    const config = topOnly
      ? { topLeft: corner, topRight: corner, bottomLeft: 0, bottomRight: 0 }
      : corner;
    const path = generateClipPath(
      state.width - 2 * inset,
      state.height - 2 * inset,
      config,
    );
    const expected = await p.evaluate((d) => {
      const n = document.createElement("div");
      n.style.clipPath = d;
      n.hidden = true;
      document.body.append(n);
      const computed = getComputedStyle(n).clipPath;
      n.remove();
      return computed;
    }, path);
    assert.notEqual(state.path, "none", selector + " sem suavização");
    assert.equal(state.path, expected, selector + " geometria Lisse");
  }
  if (mobile) {
    const card = p.locator(".card");
    const { x, width } = await card.boundingBox();
    assert.equal(x, 0);
    assert.equal(width, p.viewportSize().width);
    assert.deepEqual(await card.evaluate((el) => {
      const css = getComputedStyle(el);
      return [css.borderRadius, css.boxShadow, css.clipPath];
    }), ["0px", "none", "none"]);
  } else await check(".card", 15);
  assert.equal(
    await p
      .locator(
        ".entry[data-lisse],.entry [data-lisse],.avatar[data-lisse],.detail[data-lisse]",
      )
      .count(),
    0,
  );
  const edge = () =>
    p
      .locator(".card")
      .first()
      .evaluate((el) => getComputedStyle(el, "::before").backgroundColor);
  const idleEdge = await edge();
  if (mobile) {
    await check(".tabstrip button.current", 11);
    await button("Design").tap();
  } else {
    assert.equal(await p.locator(".actions .primary").count(), 0);
    await check(".search", 11, 1);
    await check(".card > header .ol-action", 6);
    assert.notEqual(idleEdge, "rgba(0, 0, 0, 0)");
    await button(/^Buscar(?: Ctrl K)?$/).focus();
    assert.equal(
      await button(/^Buscar(?: Ctrl K)?$/).evaluate((e) => {
        const css = getComputedStyle(e);
        return (
          css.outlineStyle === "solid" &&
          css.outlineColor !== getComputedStyle(e, "::after").backgroundColor
        );
      }),
      true,
    );
    await button("Briefing").click({ button: "right" });
    await check(".action-menu", 12, 1);
    await check(".action-menu .choice", 6);
    await p.keyboard.press("Escape");
    await button("Design").dblclick();
    assert.equal(await edge(), "rgb(76, 96, 47)");
  }
  await selectNote(p);
  await check(".note .ol-toolbar", 12, 0, false, mobile ? 0.6 : 0.25);
  await check(".note .ol-action", 6);
  if (!mobile) {
    assert(
      await p
        .locator(".note .ol-action:nth-child(5),.note .ol-action:nth-child(8)")
        .evaluateAll(
          (nodes) =>
            nodes.length === 2 &&
            nodes.every(
              (el) =>
                getComputedStyle(el, "::before").width === "1px" &&
                getComputedStyle(el).clipPath === "none",
            ),
        ),
    );
    await p.setViewportSize({ width: 1024, height: 730 });
    await check(".card", 15);
    await check(".search", 11, 1);
    await button("Fechar painel").click();
    assert.equal(await edge(), "rgb(76, 96, 47)");
    await p.locator(".board").click({ position: { x: 2, y: 52 } });
    assert.equal(await edge(), idleEdge);
    await check(".search", 11, 1);
    await check(".card", 15);
  } else {
    await button("Mais ferramentas").tap();
    await check(".note .ol-toolbar", 12);
    await button("Concluir").tap();
  }
  await button("Nova coluna").click();
  await button("Começar em branco").click();
  await p.locator(".column-title").waitFor();
  assert.equal(await p.locator("dialog").count(), 0);
  await checkVisibleIcons(p);
  await p.close();
  console.log(
    "OK Lisse offline · " +
      (mobile ? "celular" : "desktop") +
      " · raios, curvas, estados e redimensionamento",
  );
}
try {
  await run(false);
  await run(true);
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}

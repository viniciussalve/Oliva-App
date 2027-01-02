import { launchChromium } from "./chromium.mjs";
import assert from "node:assert/strict";
const browser = await launchChromium();
try {
  for (const width of [1158, 1100, 390, 320]) {
    const mobile = width < 700;
    const p = await browser.newPage({
      viewport: { width, height: 900 },
      isMobile: mobile,
      hasTouch: mobile,
      offline: true,
      colorScheme: width === 390 || width === 1100 ? "light" : "dark",
    });
    p.setDefaultTimeout(3000);
    const b = (name) => p.getByRole("button", { name, exact: true });
    await p.goto(new URL("../dist/index.html", import.meta.url).href);
    if (!mobile && await b("Expandir Produto").count()) {
      await b("Expandir Produto").click();
      await p.mouse.move(4, 4);
      await p.waitForTimeout(280);
    }
    const arrow = async (name) => {
      const r = await b("Recolher " + name).boundingBox();
      return r.x + r.width / 2;
    };
    const outer = await arrow("Organização"),
      inner = await arrow("Design");
    const row = await b("Marina Lopes").boundingBox(),
      y = row.y + row.height / 2;
    const ink = (name = "Design") =>
      b("Recolher " + name).evaluate(
        (el) => {
          const first = el.closest(".entry").nextElementSibling.firstElementChild;
          const segment = first.nextElementSibling ? first : first.querySelector(".entry");
          return getComputedStyle(segment, "::before").borderLeftColor;
        },
      );
    if (!mobile) {
      const bg = (name) =>
        b(name).evaluate(
          (el) => getComputedStyle(el.closest(".entry")).backgroundColor,
        );
      const base = await bg("Design");
      const label = (name) => b(name).locator("span").evaluate(el => getComputedStyle(el).color);
      const normal = await label("Design");
      const titleColor = (i = 0) => p.locator(".card > header > h2").nth(i).evaluate(el => getComputedStyle(el).color);
      const titleBase = await titleColor();
      const icon = async (name) => {
        const color = el => getComputedStyle(el).color;
        const symbol = await b("Alterar tipo de " + name).locator(".symbol").evaluate(color);
        assert.equal(await b("Recolher " + name).locator("svg").evaluate(color), symbol, name);
        return symbol;
      };
      const iconBase = await icon("Design");
      const start = await ink();
      const outerStart = await ink("Organização");
      await b("Design").hover();
      await p.waitForTimeout(220);
      const parentHover = await ink();
      assert.notEqual(parentHover, start);
      const pathHover = await ink("Organização");
      assert.notEqual(pathHover, outerStart);
      assert.notEqual(pathHover, parentHover);
      await b("Marina Lopes").hover();
      await p.waitForTimeout(220);
      assert.equal(await ink(), pathHover);
      assert.equal(await ink("Organização"), pathHover);
      assert.equal(await ink("Produto"), start);
      const soft = await label("Design");
      assert.equal(await titleColor(), soft);
      assert.equal(await titleColor(1), titleBase);
      const iconSoft = await icon("Design");
      assert.notEqual(iconSoft, iconBase);
      assert.equal(await icon("Organização"), iconSoft);
      assert.equal(await icon("Produto"), iconBase);
      assert.notEqual(soft, normal);
      assert.equal(await label("Organização"), soft);
      assert.equal(await label("Produto"), normal);
      assert.equal(await label("Marina Lopes"), normal);
      await p.mouse.move(inner, y);
      await p.waitForTimeout(250);
      assert.equal(await ink("Organização"), outerStart);
      assert.equal(await ink(), parentHover);
      assert.notEqual(await ink(), start);
      assert.notEqual(await bg("Design"), base);
      assert.equal(await bg("Organização"), base);
      await b("Design").click();
      await p.mouse.move(4, 4);
      await p.waitForTimeout(220);
      assert.equal(await ink(), parentHover);
      await b("Marina Lopes").hover();
      await p.waitForTimeout(220);
      assert.equal(await ink(), parentHover);
      await b("Marina Lopes").click();
      await p.mouse.move(4, 4);
      await p.waitForTimeout(220);
      assert.equal(await ink(), parentHover);
      assert.equal(await ink("Organização"), parentHover);
      assert.equal(await ink("Produto"), start);
      const selectedPath = await label("Design");
      assert.equal(await titleColor(), selectedPath);
      const iconSelected = await icon("Design");
      assert.notEqual(iconSelected, iconSoft);
      assert.notEqual(iconSelected, iconBase);
      assert.equal(await icon("Organização"), iconSelected);
      assert.notEqual(selectedPath, normal);
      assert.notEqual(selectedPath, soft);
      assert.equal(await label("Organização"), selectedPath);
      await b("Sofia Reis").hover();
      await p.waitForTimeout(220);
      assert.equal(await titleColor(), selectedPath);
      assert.equal(await label("Produto"), soft);
      assert.equal(await icon("Produto"), iconSoft);
      assert.equal(await icon("Organização"), iconSelected);
      assert.equal(await icon("Design"), iconSelected);
      assert.equal(await label("Organização"), selectedPath);
      assert.equal(await label("Design"), selectedPath);
      assert.equal(await ink("Produto"), pathHover);
      assert.equal(await ink("Organização"), parentHover);
      assert.equal(await ink(), parentHover);
      await b("Organização").click();
      await p.mouse.move(4, 4);
      await p.waitForTimeout(220);
      assert.equal(await label("Design"), normal);
      assert.equal(await icon("Design"), iconBase);
      assert.equal(await icon("Produto"), iconBase);
      assert.equal(await label("Produto"), normal);
      assert.equal(await ink(), start);
      assert.equal(await ink("Organização"), parentHover);
      await p.keyboard.press("Escape");
      await p.waitForTimeout(220);
      assert.equal(await titleColor(), titleBase);
      await p
        .locator(".card")
        .first()
        .screenshot({
          path: width === 1158 ? "dist/test-artifacts/guide-hover.png" : "dist/test-artifacts/guide-light.png",
        });
      const lastRow = await b("Clara Dias").boundingBox();
      await p.mouse.move(inner + 4, lastRow.y + lastRow.height / 2);
      await p.waitForTimeout(200);
      assert.notEqual(await bg("Design"), base);
      assert.equal(await bg("Clara Dias"), base);
      await p.mouse.move(outer, y);
      await p.waitForTimeout(200);
      assert.equal(await ink(), start);
      assert.equal(await bg("Design"), base);
      assert.notEqual(await bg("Organização"), base);
      await p.mouse.move(4, 4);
      await p.waitForTimeout(200);
      assert.equal(await bg("Organização"), base);
    }
    const click = (x, y) =>
      mobile ? p.touchscreen.tap(x, y) : p.mouse.click(x, y);
    await click(inner + 3, y);
    await b("Expandir Design").waitFor();
    await b("Recolher Organização").waitFor();
    await p.waitForTimeout(240);
    assert.equal(await b("Marina Lopes").count(), 0);
    await b("Expandir Design").click();
    await p.waitForTimeout(280);
    await click(outer, y);
    await b("Expandir Organização").waitFor();
    await p.waitForTimeout(240);
    await b("Expandir Organização").click();
    await p.waitForTimeout(280);
    await b("Recolher Design").waitFor();
    const last = await b("Clara Dias").boundingBox();
    await click(inner + 3, last.y + last.height / 2);
    await b("Expandir Design").waitFor();
    assert.equal(
      await p.locator(".entry.chosen,.detail,.move-preview").count(),
      0,
    );
    console.log("OK", width);
    await p.close();
  }
} finally {
  await browser.close();
}

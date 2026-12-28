import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const browser = await chromium.launch({ channel: "msedge", headless: true });
try {
  for (const colorScheme of ["dark", "light"]) {
    const p = await browser.newPage({
      viewport: { width: 1158, height: 500 },
      colorScheme,
      offline: true,
    });
    p.setDefaultTimeout(3500);
    await p.goto(new URL("../dist/index.html", import.meta.url).href);
    const check = async (selector, x, y) => {
      const area = p.locator(selector).first();
      await area.waitFor();
      const state = () =>
        area.evaluate((el) => [
          getComputedStyle(el, "::-webkit-scrollbar-thumb").backgroundColor,
          el.clientWidth,
          el.clientHeight,
        ]);
      await p.mouse.move(1, 1);
      await p.waitForTimeout(260);
      const before = await state();
      console.log(selector, before);
      assert.equal(before[0], "rgba(0, 0, 0, 0)");
      await p.mouse.move(x, y);
      await p.waitForTimeout(260);
      assert.deepEqual(await state(), before);
      const box = await area.boundingBox();
      assert.equal(
        await area.evaluate(
          (el) => getComputedStyle(el, "::-webkit-scrollbar").width,
        ),
        "4px",
      );
      assert.equal(
        await area.evaluate(
          (el) => getComputedStyle(el, "::-webkit-scrollbar-button").display,
        ),
        "none",
      );
      await area.evaluate((el) => (el.scrollTop += 28));
      await p.waitForTimeout(210);
      assert.notEqual((await state())[0], before[0]);
      await p.waitForTimeout(720);
      assert.deepEqual(await state(), before);
      await p.mouse.move(box.x + box.width - 14, y);
      await p.waitForTimeout(220);
      const after = await state();
      assert.notEqual(before[0], after[0]);
      assert.deepEqual(before.slice(1), after.slice(1));
      await p.mouse.move(1, 1);
      await p.waitForTimeout(260);
      assert.deepEqual(await state(), before);
    };
    const slider = p.locator(".board-slider");
    const opacity = () => slider.evaluate((el) => getComputedStyle(el).opacity);
    await p.mouse.move(950, 200);
    await p.waitForTimeout(300);
    assert.equal(await opacity(), "0");
    await p.mouse.wheel(0, 100);
    await p.waitForTimeout(400);
    assert.equal(await opacity(), "1");
    await p.waitForTimeout(950);
    assert.equal(await opacity(), "0");
    const r = await slider.boundingBox();
    await p.mouse.move(r.x + r.width / 2, r.y + r.height / 2);
    await p.waitForTimeout(150);
    assert.equal(await opacity(), "1");
    await p.mouse.down();
    await p.mouse.move(r.x + 30, r.y + 12, { steps: 6 });
    await p.mouse.up();
    await p.waitForTimeout(450);
    assert.equal(await p.locator(".board").evaluate((el) => el.scrollLeft), 0);
    await check(".scroll-tree", 150, 220);
    await p.getByRole("button", { name: "Buscar", exact: true }).click();
    await check(".sheet-scroll", 560, 250);
    await p.keyboard.press("Escape");
    await p.getByRole("button", { name: "Novo site", exact: true }).dblclick();
    await p.locator(".details-scroll").waitFor();
    await p.waitForTimeout(350);
    await check(".details-scroll", 980, 250);
    await p.close();
  }
} finally {
  await browser.close();
}

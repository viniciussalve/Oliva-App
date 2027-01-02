import { launchChromium } from "./chromium.mjs";
import assert from "node:assert/strict";
import { checkVisibleIcons } from "./icons.mjs";
const browser = await launchChromium();
try {
  for (const width of [1158, 800, 1550, 1920]) {
    const p = await browser.newPage({
      viewport: { width, height: width === 1920 ? 1080 : 800 },
      colorScheme: width === 1158 ? "dark" : "light",
      offline: true,
      reducedMotion: width === 800 ? "reduce" : "no-preference",
    });
    p.setDefaultTimeout(3500);
    await p.goto(new URL("../dist/index.html", import.meta.url).href);
    const b = (name) => p.getByRole("button", { name, exact: true });
    const saved = p.locator(".workspace > .save");
    await saved.waitFor();
    assert.equal(await p.locator(".topbar .save").count(), 0);
    assert((await saved.boundingBox()).y > p.viewportSize().height - 85);
    const opacity = () => saved.locator("span").evaluate(el => getComputedStyle(el).opacity);
    assert.equal(await opacity(), "0");
    await saved.hover();
    await p.waitForTimeout(200);
    assert.equal(await opacity(), "1");
    assert.equal(await p.locator(".foot").count(), 0);
    await checkVisibleIcons(p);
    const start = b("Ir para o início"),
      end = b("Ir para o fim");
    assert(await start.isDisabled());
    await end.click();
    await p.waitForFunction(
      () => document.querySelector(".board-nav button:last-child").disabled,
    );
    await p.waitForTimeout(150);
    const cards = p.locator(".card");
    const x = (await cards.last().boundingBox()).x;
    console.log(width, x);
    if (width === 1158) await p.screenshot({ path: "dist/test-artifacts/end.png" });
    const inset = width === 1920 ? 240 : 32;
    assert.equal(x, inset);
    await start.click();
    await p.waitForFunction(
      () => document.querySelector(".board-nav button").disabled,
    );
    await p.waitForTimeout(150);
    assert.equal((await cards.first().boundingBox()).x, inset);
    const plus = await b("Nova coluna").boundingBox();
    const nav = await p.locator(".board-nav").boundingBox();
    const card = await cards.first().boundingBox();
    const identity = await p.locator(".identity").boundingBox();
    assert.equal(width - plus.x - plus.width, identity.x);
    assert.equal(p.viewportSize().height - plus.y - plus.height, 20);
    assert.equal(nav.y, plus.y);
    const ai = await p.locator(".ai-trigger").boundingBox();
    assert.equal(ai.x - nav.x - nav.width, 12);
    assert.equal(plus.x - ai.x - ai.width, 12);
    assert.equal((await saved.boundingBox()).y, plus.y);
    assert.ok(plus.y - card.y - card.height >= 20);
    if (width === 1158) await p.screenshot({ path: "dist/test-artifacts/start.png" });
    if (width === 1920) {
      assert.equal((await p.locator(".identity").boundingBox()).x, 32);
      assert.equal(
        await p
          .locator(".board")
          .evaluate((el) => getComputedStyle(el).maskImage),
        "none",
      );

      assert.equal(
        await p
          .locator(".avatar")
          .first()
          .evaluate((el) => getComputedStyle(el).backgroundColor),
        "rgb(235, 238, 220)",
      );
    }
    if (width === 1920) {
      await p.screenshot({ path: "dist/test-artifacts/wide.png" });
      await p.locator(".board").evaluate((el) => (el.scrollLeft = 370));
      await p.waitForFunction(
        () => document.querySelector(".board").scrollLeft === 293,
      );
      assert.equal((await cards.nth(1).boundingBox()).x, inset);
    }
    if (width === 1158) {
      await p.setViewportSize({ width, height: 420 });
      const tree = p.locator(".scroll-tree").first();
      const top = () => tree.evaluate((el) => el.scrollTop);
      const board = p.locator(".board");
      const wheel = async (x, y, dy) => {
        await p.mouse.move(x, y);
        await p.mouse.wheel(0, dy);
        await p.waitForTimeout(500);
      };
      const offset = () => board.evaluate((el) => el.scrollLeft);
      await wheel(140, 300, 100);
      assert((await top()) > 0);
      assert.equal(await offset(), 0);
      await wheel(140, 105, 100);
      assert((await top()) > 100);
      await tree.evaluate((el) => (el.scrollTop = el.scrollHeight));
      await wheel(140, 300, 100);
      assert.equal(await offset(), 293);
      await wheel(1050, 300, -100);
      assert.equal(await offset(), 0);
      await tree.evaluate((el) => (el.scrollTop = 0));
      await p.mouse.move(140, 300);
      await p.mouse.down({ button: "middle" });
      await p.mouse.move(145, 180, { steps: 6 });
      assert.equal(await top(), 120);
      await p.mouse.up({ button: "middle" });
      await p.mouse.move(130, 260);
      assert.equal(await top(), 120);
      assert.equal(await p.locator(".panning").count(), 0);
      await p.setViewportSize({ width, height: 800 });
      await b("Nova coluna").click();
      await b("Começar em branco").click();
      await p.locator(".column-title").press("Enter");
      await p.locator(".empty-column").waitFor();
      await checkVisibleIcons(p);
      await p.waitForTimeout(550);
      await p.screenshot({ path: "dist/test-artifacts/empty.png" });
      await cards
        .last()
        .getByRole("button", { name: "Adicionar item", exact: true })
        .click();
      await p.locator(".who textarea").waitFor();
    }
    if (width === 1550) {
      const board = p.locator(".board");
      const scroll = () => board.evaluate((el) => el.scrollLeft);
      await p.mouse.move(180, 220);
      await p.mouse.wheel(0, 100);
      await p.waitForTimeout(550);
      assert.equal(await scroll(), 293);
      await p.mouse.move(1250, 400);
      await p.mouse.wheel(0, -100);
      await p.waitForTimeout(550);
      assert.equal(await scroll(), 0);
      await p.mouse.wheel(0, 100);
      await p.mouse.wheel(0, 100);
      await p.waitForTimeout(620);
      assert.equal(await scroll(), 586);
      await start.click();
      await p.waitForTimeout(600);
      // Release at rest between columns, inside the expanded snap range.
      await p.mouse.move(318, 400);
      await p.mouse.down();
      await p.mouse.move(190, 400, { steps: 5 });
      assert.equal(await scroll(), 128);
      await p.waitForTimeout(130);
      await p.mouse.up();
      await p.waitForTimeout(450);
      assert.equal(await scroll(), 0);
      // Same displacement with momentum from the open canvas.
      await p.mouse.move(1170, 400);
      await p.mouse.down();
      await p.mouse.move(1042, 400, { steps: 3 });
      await p.mouse.up();
      await p.waitForTimeout(500);
      assert.equal(await scroll(), 293);
      await p.mouse.move(12, 450);
      await p.mouse.down();
      await p.mouse.move(300, 450, { steps: 6 });
      await p.mouse.up();
      await p.waitForTimeout(400);
      assert.equal(await scroll(), 0);
    }
    if (width === 1920 || width === 800) {
      if (width === 1920) await start.click();
      await p.waitForFunction(
        () => document.querySelector(".board").scrollLeft === 0,
      );
      await p.waitForTimeout(200);
      await cards.first().locator("h2").dblclick();
      await p.waitForTimeout(550);
      if (width === 1920) {
        await p.mouse.move(960, 680);
        await p.mouse.down();
        await p.mouse.move(915, 680, { steps: 5 });
        await p.mouse.up();
        await p.waitForTimeout(350);
      }
      const centered = (index) =>
        p.waitForFunction((i) => {
          const r = document
            .querySelectorAll(".card")
            [i].getBoundingClientRect();
          return Math.abs(r.left + r.width / 2 - innerWidth / 2) < 1;
        }, index);
      await centered(0);
      await p.waitForTimeout(200);
      assert.equal(await cards.first().getAttribute("data-focus-col"), "true");
      await start.click();
      await p.waitForFunction(
        () =>
          document.querySelector(".card").getBoundingClientRect().left ===
          (innerWidth === 1920 ? 240 : 32),
      );
      const x = inset + 420;
      await p.mouse.dblclick(x, 680);
      await centered(1);
      await p.waitForTimeout(250);
      await p.mouse.move(width / 2, 680);
      await p.mouse.down();
      await p.mouse.move(width / 2 - 200, 680, { steps: 8 });
      assert.equal(
        Math.round((await cards.nth(1).boundingBox()).x),
        width / 2 - 340,
      );
      await p.mouse.up();
      await p.waitForTimeout(450);
      assert.equal(
        await p.locator(".sliding,.move-preview,.detail").count(),
        0,
      );
      assert.deepEqual(await cards.locator("h2").allTextContents(), [
        "Estúdio",
        "Projetos",
        "Referências",
      ]);
    }
    await p.close();
  }
} finally {
  await browser.close();
}

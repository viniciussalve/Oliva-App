import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const browser = await chromium.launch({ channel: "msedge", headless: true });
try {
  for (const width of [1158, 390, 320]) {
    const p = await browser.newPage({
      viewport: { width, height: 880 },
      isMobile: width < 700,
      hasTouch: width < 700,
      offline: true,
      colorScheme: width === 390 ? "light" : "dark",
      reducedMotion: width === 320 ? "reduce" : "no-preference",
    });
    p.setDefaultTimeout(3500);
    await p.goto(new URL("../dist/index.html", import.meta.url).href);
    const btn = (name) => p.getByRole("button", { name, exact: true });
    const fold = btn("Recolher Design"),
      unfold = btn("Expandir Design");
    await fold.waitFor();
    const branch = p.locator(
      ".entry:has(.node-name[title='Design']) + .branch",
    );
    const full = (await branch.boundingBox()).height;
    const toggle = async (button) =>
      button.evaluate(async (el) => {
        el.click();
        await Promise.resolve();
        const list = el.closest(".entry").nextElementSibling;
        if (!list?.matches(".branch")) return null;
        const a = list.getAnimations().find((a) => a.id === "branch-reveal");
        if (!a) return "instant";
        const before = list.getBoundingClientRect().height;
        a.pause();
        a.currentTime = a.effect.getTiming().duration * 0.32;
        return {
          before,
          height: list.getBoundingClientRect().height,
          inert: list.inert,
          clip: getComputedStyle(list).overflow,
        };
      });
    if (width === 320) {
      assert.equal(await toggle(fold), null);
      assert.equal(await toggle(unfold), "instant");
    } else {
      const mid = await toggle(fold);
      console.log(width, full, mid);
      assert(
        mid.height > 0 && mid.height < full && mid.inert && mid.clip === "clip",
      );
      const back = await toggle(unfold);
      assert(Math.abs(back.before - mid.height) < 1);
      assert(!back.inert);
      await branch.evaluate((el) => el.getAnimations()[0].finish());
      await p.waitForTimeout(100);
      assert.equal((await branch.boundingBox()).height, full);
      await fold.click();
      await branch.waitFor({ state: "detached" });
      const opening = await toggle(unfold);
      assert(opening.height > 0 && opening.height < full);
      await p
        .locator(".card")
        .first()
        .screenshot({ path: "../branch-mid-" + width + ".png" });
      await branch.evaluate((el) => el.getAnimations()[0].play());
      await p.waitForTimeout(300);
      assert.equal((await branch.boundingBox()).height, full);
      await btn("Recolher tudo em Estúdio").click();
      await p
        .locator(".card")
        .first()
        .locator(".branch")
        .first()
        .waitFor({ state: "detached" });
      await btn("Expandir tudo em Estúdio").click();
      await p.waitForTimeout(350);
      await btn("Marina Lopes").waitFor();
    }
    await p.close();
  }
} finally {
  await browser.close();
}

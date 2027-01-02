import { openSampleBoard } from "./chromium.mjs";
import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import { checkVisibleIcons } from "./icons.mjs";
const browser = await chromium.launch(process.env.CHROMIUM_PATH ? {executablePath:process.env.CHROMIUM_PATH} : {channel:"msedge"});
try {
  for (const width of [1158, 320]) {
    const page = await browser.newPage({
      viewport: { width, height: width === 320 ? 620 : 947 },
      offline: true,
    });
    page.setDefaultTimeout(4500);
    await openSampleBoard(page);
    const btn = (name) => page.getByRole("button", { name, exact: true });
    await btn(/^Buscar(?: Ctrl K)?$/).click();
    const input = page.getByLabel("Busca", { exact: true });
    await input.waitFor();
    await page
      .locator(".search-sheet")
      .evaluate((el) =>
        Promise.all(el.getAnimations().map((animation) => animation.finished)),
      );
    const fieldTop = (await input.boundingBox()).y;
    await input.fill("@");
    const dialog = page.locator(".search-sheet");
    if (width > 760) assert.equal((await dialog.boundingBox()).width, 600);
    assert.equal(await dialog.locator(".type-options button").count(), 6);
    assert.equal(await dialog.getByText("Equipe", { exact: true }).count(), 0);
    await checkVisibleIcons(page);
    await page.screenshot({ path: "dist/test-artifacts/search-" + width + ".png" });
    await dialog.getByText("Pessoa", { exact: true }).click();
    assert.equal(await input.inputValue(), "@pessoa ");
    await input.fill("@pessoa marina");
    assert.equal(await dialog.locator(".choice").count(), 1);
    await input.fill("@arquivo marina");
    assert.equal(await dialog.locator(".choice").count(), 0);
    assert.equal((await input.boundingBox()).y, fieldTop);
    await btn("Limpar busca").click();
    assert.equal(await input.inputValue(), "");
    await input.press("ArrowUp");
    assert.equal((await input.boundingBox()).y, fieldTop);
    assert(
      await dialog.locator(".sheet-scroll").evaluate((el) => el.scrollTop > 0),
    );
    await input.fill("@pessoa ");
    await input.press("ArrowDown");
    await input.press("ArrowDown");
    const selected = dialog.locator('.choice[aria-selected="true"]');
    const title = await selected.locator("strong").innerText();
    await input.press("Enter");
    await page.locator(".who textarea").waitFor();
    assert.equal(await page.locator(".who textarea").inputValue(), title);
    await page.keyboard.press("Escape");
    await page.locator(".detail").waitFor({ state: "detached" });
    await btn(/^Buscar(?: Ctrl K)?$/).click();
    await btn("@pessoa").click();
    assert.equal(await input.inputValue(), "@pessoa");
    await btn("Limpar busca").click();
    await btn("Limpar buscas recentes").click();
    assert.equal(await btn("@pessoa").count(), 0);
    await input.fill("@loc");
    await input.press("ArrowDown");
    await input.press("Enter");
    assert.equal(await input.inputValue(), "@local ");
    await input.fill("masp @LOCAL");
    await input.press("Enter");
    await btn("Alterar tipo · Local").waitFor();
    await page.waitForTimeout(360);
    const trigger = page.locator(".type-trigger");
    await trigger.hover();
    assert.equal(
      await trigger.evaluate((el) => getComputedStyle(el).backgroundColor),
      "rgba(0, 0, 0, 0)",
    );
    assert.equal((await trigger.locator("svg").boundingBox()).width, 22);
    if (width > 760) {
      const sizes = await page
        .locator(".path > button svg")
        .evaluateAll((nodes) =>
          nodes.map((n) => n.getBoundingClientRect().width),
        );
      console.log(sizes);
      assert.equal(new Set(sizes).size, 1);
    }
    await page.close();
    console.log("OK busca", width);
  }
} finally {
  await browser.close();
}

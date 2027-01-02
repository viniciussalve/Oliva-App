import { openSampleBoard, launchChromium } from "./chromium.mjs";
import assert from "node:assert/strict";
import { checkVisibleIcons } from "./icons.mjs";
const browser = await launchChromium();
try {
  for (const width of [320, 1158, 840]) {
    const p = await browser.newPage({
      viewport: { width, height: 947 },
      colorScheme: width === 840 ? "light" : "dark",
      offline: true,
    });
    p.setDefaultTimeout(4000);
    const b = (name) => p.getByRole("button", { name, exact: true }),
      shot = (n) =>
        p.screenshot({ path: "dist/test-artifacts/" + n + ".png", animations: "disabled" });
    await openSampleBoard(p);
    await b("Filtrar por tipo").click();
    const dialog = p.locator(".search-sheet");
    await dialog.waitFor();
    await checkVisibleIcons(p);
    assert.equal(await dialog.locator("p.muted").count(), 0);
    assert.ok((await dialog.boundingBox()).height < 780);
    await dialog.getByText("Local", { exact: true }).click();
    assert.equal(
      await p.getByLabel("Busca", { exact: true }).inputValue(),
      "@local ",
    );
    await b("Fechar janela").click();
    if (width > 760) {
      await p.locator(".card h2").nth(1).click();
      await p.waitForTimeout(170);
      assert.ok(
        await p
          .locator(".card")
          .first()
          .evaluate((el) => +getComputedStyle(el).opacity < 1),
      );
      await shot("focus-" + width);
    }
    assert.equal(await p.locator(".gallery").count(), 0);
    if (width === 320) {
      for (const [label, region] of [["Novo item", ".dock"], ["Nova coluna", ".topbar"]]) {
        const plus = await b(label).boundingBox();
        const area = await p.locator(region).boundingBox();
        assert.ok(plus.y >= area.y && plus.y + plus.height <= area.y + area.height);
        assert.ok(plus.width >= 44 && plus.height >= 44);
      }
      await shot("dock-320");
    }
    await b("Nova coluna").click();
    await p.locator(".template-drawer").waitFor();
    await p.waitForTimeout(340);
    await checkVisibleIcons(p);
    assert.equal(await p.getByRole("heading", { name: "Como começar?" }).count(), 1);
    await shot("templates-" + width);
    await p.keyboard.press("Escape");
    await b("Nova coluna").click();
    await b("Modelo Pesquisa, 5 itens").click();
    await p.waitForTimeout(300);
    const current = p.locator(".card[data-focus-col]");
    assert.equal(await current.locator("h2").getAttribute("title"), "Pesquisa");
    const rect = await current.boundingBox();
    assert.ok(rect.x >= 0 && rect.x + rect.width <= width + 1);
    if (width > 760) {
      assert.equal(await p.locator(".template-drawer").count(), 0);
      await shot("created-" + width);
    }
    await b("Nova coluna").click();
    await b("Começar em branco").click();
    const input = p.locator(".column-title");
    await input.waitFor();
    assert.equal(await p.locator("dialog").count(), 0);
    assert.ok(
      await input.evaluate(
        (el) =>
          el === document.activeElement && el.selectionEnd === el.value.length,
      ),
    );
    await p.waitForTimeout(240);
    await b("Nova coluna").waitFor();
    await shot("inline-" + width);
    await p.keyboard.type("Teste");
    await input.press("Enter");
    await p.getByRole("region", { name: "Teste", exact: true }).waitFor();
    if (width > 760) {
      await p.locator(".board").evaluate((el) => (el.scrollLeft = 0));
      await b("Nova coluna").waitFor();
      await shot("floating-" + width);
      await b("Nova coluna").click();
      await b("Nova coluna").waitFor({ state: "detached" });
    }
    console.log("OK", width);
    await p.close();
  }
} finally {
  await browser.close();
}

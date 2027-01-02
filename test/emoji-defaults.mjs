import assert from "node:assert/strict";
import { launchChromium } from "./chromium.mjs";

const browser = await launchChromium();
try {
  for (const width of [1158, 320]) {
    const page = await browser.newPage({
      viewport: { width, height: 800 },
      reducedMotion: "reduce",
      hasTouch: width < 700,
      isMobile: width < 700,
    });
    page.setDefaultTimeout(4000);
    await page.goto(new URL("../dist/index.html", import.meta.url).href);
    const button = (name) => page.getByRole("button", { name, exact: true });
    const dialog = page.locator("dialog[open]");
    const save = () => page.locator('.app[data-status="Salvo"]').waitFor();
    await page.locator(".workspace-name").click();
    await button("Criar tipo").click();
    const name = dialog.getByLabel("Nome", { exact: true });
    await name.fill("Livros");
    const selected = dialog.locator('.symbols [aria-pressed="true"]');
    assert.equal(await selected.innerText(), "📚");
    assert(await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth + 2));
    if (width === 320) {
      await button("Emojis").press("Enter");
      await dialog
        .getByRole("button", { name: "Emoji · Foguete" })
        .press("Space");
      await name.fill("Livros favoritos");
      assert.equal(await selected.innerText(), "🚀");
    }
    await dialog.getByRole("button", { name: "Criar tipo" }).click();
    await save();
    await page.reload();
    await button("Alterar tipo de Organização").click();
    const type = page.getByRole("menuitemradio", { name: /^Livros/ });
    assert.equal(
      await type.locator(".type-emoji").innerText(),
      width === 320 ? "🚀" : "📚",
    );
    await type.click();
    if (width === 1158) {
      await button("Nova coluna").click();
      await button("Começar em branco").click();
      await page.locator(".column-title").fill("Viagens");
      await page.keyboard.press("Enter");
      const edit = button("Alterar emoji da coluna Viagens");
      assert.equal(await edit.innerText(), "✈️");
      await edit.click();
      await page.getByText("Remover emoji", { exact: true }).click();
      await save();
      await page.reload();
      await button("Escolher emoji da coluna Viagens").waitFor();
    }
    await page.close();
    console.log("OK emojis", width);
  }
} finally {
  await browser.close();
}

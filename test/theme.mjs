import { openSampleBoard, launchChromium } from "./chromium.mjs";
import assert from "node:assert/strict";
import { checkVisibleIcons } from "./icons.mjs";
const browser = await launchChromium();
try {
  for (const width of [1158, 390]) {
    const p = await browser.newPage({
      viewport: { width, height: width === 390 ? 844 : 947 },
      offline: true,
      colorScheme: width === 390 ? "dark" : "light",
    });
    p.setDefaultTimeout(4000);
    const btn = (name) => p.getByRole("button", { name, exact: true });
    const shot = (name) =>
      p.screenshot({ path: "dist/test-artifacts/" + name + ".png", animations: "disabled" });
    const scheme = () =>
      p.evaluate(() => getComputedStyle(document.documentElement).colorScheme);
    async function checkTone(selector, value) {
      const icons = p.locator(selector);
      await icons.first().waitFor();
      assert.deepEqual(await icons.evaluateAll(nodes => [...new Set(nodes.map(node => getComputedStyle(node).color))]), [value]);
    }
    const darkIcon = "rgb(173, 173, 173)";
    await openSampleBoard(p);
    await btn(/Opções do espaço$/).waitFor();
    if (width === 1158) {
      assert.equal(await scheme(), "light");
      await checkTone(".entry:not(:has(> .expand)) .symbol", "rgb(115, 115, 115)");
      await checkTone(".entry:has(> .expand) .symbol", "rgb(76, 96, 47)");
      await btn(/^Buscar(?: Ctrl K)?$/).click();
      await checkTone(".search-sheet .choice .symbol", "rgb(115, 115, 115)");
      await p.keyboard.press("Escape");
      await btn(/Opções do espaço$/).click();
      await btn("Tema escuro").click();
      await p.reload();
      await btn("Briefing").waitFor();
      await btn("Expandir Pesquisa").click();
      await btn("Entrevistas").hover();
      await btn("Fixar Entrevistas").click();
      const ghost = p.locator(".pin-origin");
      await ghost.waitFor();
      assert.equal(await ghost.innerText(), "Entrevistas");
      assert.equal(await ghost.locator("button,[data-node]").count(), 0);
      assert.equal(await btn("Entrevistas").count(), 1);
      await p.mouse.move(15, 10);
      await p.waitForTimeout(300);
      await checkTone(".entry:not(:has(> .expand)) .symbol", darkIcon);
      await checkTone(".entry:has(> .expand) .symbol", "rgb(192, 209, 143)");
      await checkTone(".avatar", "rgb(192, 209, 143)");
      assert.equal(await p.locator(".avatar").first().evaluate(el => getComputedStyle(el).backgroundColor), "rgb(58, 66, 46)");
      await shot("dark-board");
      await btn(/^Buscar(?: Ctrl K)?$/).click();
      await checkTone(".search-sheet .choice .symbol", darkIcon);
      await p.getByLabel("Busca", { exact: true }).fill("@");
      await shot("dark-search");
      await p.keyboard.press("Escape");
      await p.keyboard.press("Escape");
    }
    assert.equal(await scheme(), "dark");
    if (width === 390) {
      await btn("Design").click();
    } else await btn("Design").dblclick();
    await p.mouse.move(2, 2);

    await p.locator(".map-frame").waitFor();
    await p.waitForTimeout(350);
    await checkTone(".who .symbol", darkIcon);
    await checkVisibleIcons(p);
    assert.equal(
      await p
        .locator(".ol-structure")
        .getByText(/nível|níveis/)
        .count(),
      0,
    );
    await btn("Novo").waitFor();
    await shot("dark-panel-" + width);
    await btn(width === 390 ? "Concluir" : "Fechar painel").click();
    await p.locator(".detail").waitFor({ state: "detached" });
    await btn(/Opções do espaço$/).click();
    await shot("dark-menu-" + width);
    await btn("Tema claro").click();
    assert.equal(await scheme(), "light");
    await p.reload();
    await btn("Design").waitFor();
    assert.equal(await scheme(), "light");
    if (width === 390) await btn("Design").click();
    else await btn("Design").dblclick();
    await p.locator(".map-frame").waitFor();
    await p.mouse.move(1, 1);
    await p.waitForTimeout(350);
    await shot("light-panel-" + width);
    const panel = p.locator("#current-item");
    const tasks = panel.locator('.ProseMirror > ul[data-type="taskList"]');
    assert.ok(await tasks.evaluate(el => {
      const heading = el.previousElementSibling;
      return Math.abs(heading.getBoundingClientRect().bottom - el.getBoundingClientRect().top) < 1 &&
        getComputedStyle(el).backgroundColor === getComputedStyle(heading).backgroundColor;
    }));
    const box = tasks.locator("input").nth(1);
    await box.check();
    await box.uncheck();
    const toggle = panel.locator(".ol-structure > button");
    await toggle.click();
    assert.equal(await panel.locator(".ol-group").count(),0);
    await toggle.click();
    await panel.locator(".ol-group .branch-map").waitFor();
    const footer = p.locator(".detail > footer");
    const top = (await footer.boundingBox()).y;
    await panel.evaluate(el => el.scrollTop = el.scrollHeight);
    assert.equal((await footer.boundingBox()).y,top);
    assert.ok(await panel.evaluate(el => el.scrollWidth <= el.clientWidth));
    for (const name of width === 390 ? ["Novo", "Concluir"] : ["Novo"]) {
      const action = footer.getByRole("button", { name, exact: true });
      assert.equal(await action.innerText(), "");
      assert(await action.locator('svg[aria-hidden="true"]').isVisible());
      if (width === 390) {
        const box = await action.boundingBox();
        assert(box.width >= 44 && box.height >= 44);
      }
    }
    await btn(width === 390 ? "Concluir" : "Fechar painel").click();
    await p.locator(".detail").waitFor({state:"detached"});
    if (width === 1158) {
      await btn("Desafixar Entrevistas").click();
      assert.equal(await p.locator(".pin-origin").count(), 0);
      await btn("Fixar Entrevistas").waitFor({ state: "attached" });
    }
    console.log("OK temas", width);
  }
} finally {
  await browser.close();
}

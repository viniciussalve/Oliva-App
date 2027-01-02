import { openSampleBoard } from "./chromium.mjs";
import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import { checkVisibleIcons } from "./icons.mjs";
const browser = await chromium.launch(process.env.CHROMIUM_PATH ? {executablePath:process.env.CHROMIUM_PATH} : {channel:"msedge"});
try {
  for (const width of [638, 1158, 320]) {
    const mobile = width <= 638;
    const p = await browser.newPage({
      viewport: { width, height: width === 638 ? 689 : 860 },
      offline: true,
      colorScheme: width === 320 ? "light" : "dark",
      reducedMotion: "reduce",
    });
    p.setDefaultTimeout(3000);
    const b = (name) => p.getByRole("button", { name, exact: true }),
      tab = (name) => p.getByRole("tab", { name, exact: true });
    await openSampleBoard(p);
    if (mobile) await b("Design").click();
    else await b("Design").dblclick();
    await tab("Design").waitFor();
    assert(
      await tab("Design").evaluate((el) => el.scrollWidth <= el.clientWidth),
    );
    assert(
      await p
        .locator(".item-tabs")
        .evaluate(
          (el) =>
            [el, el.previousElementSibling].every(
              (node) => getComputedStyle(node).borderBottomWidth === "0px",
            ) &&
            el.querySelector(".item-tab").getBoundingClientRect().left ===
              document.querySelector(".who").getBoundingClientRect().left,
        ),
    );
    await p.locator(".ProseMirror").click();
    await p.keyboard.type("Teste de abas");
    const bar = p.locator(".note .ol-toolbar");
    assert(!await bar.isVisible());
    const y=(await p.locator(".ProseMirror").boundingBox()).y;
    await p.keyboard.press("Control+a");
    await bar.waitFor();
    await p.locator(".detail").screenshot({path:"dist/test-artifacts/selection-"+width+".png"});
    assert.equal((await bar.boundingBox()).height, mobile ? 42 : 30);
    assert.equal((await p.locator(".ProseMirror").boundingBox()).y,y);
    assert.equal(await p.locator(".ProseMirror p").first().evaluate(el=>getComputedStyle(el,"::selection").backgroundColor),width===320?"rgb(93, 101, 59)":"rgb(192, 209, 143)");
    await bar.locator('[data-tool="0"]').click();
    await p.locator(".ProseMirror strong").first().waitFor();
    if (mobile) {
      const more = bar.locator("button[aria-expanded]");
      await more.click();
      assert.equal(await more.getAttribute("aria-expanded"), "true");
      assert(await bar.evaluate(el => el.scrollWidth <= el.clientWidth));
      await more.click();
    }
    await p.keyboard.press("ArrowRight");
    await bar.waitFor({state:"hidden"});
    await p.keyboard.press("Control+Home");
    await p.keyboard.press("ArrowRight");
    await p.keyboard.press("ArrowRight");
    const firstLine = await p.locator(".ProseMirror p").first().innerText();
    await b("Abrir em nova aba").click();
    await p.getByLabel("Busca", { exact: true }).fill("Ana Martins");
    await p.keyboard.press("Enter");
    await tab("Ana Martins").waitFor();
    const stripHeight = (await p.locator(".item-tabs").boundingBox()).height;
    if (mobile) assert.equal(stripHeight, 44);
    else assert(stripHeight <= 35);
    const list = p.getByRole("tablist", { name: "Itens abertos" });
    assert.equal(await list.getByRole("tab").count(), 2);
    assert.equal(await list.locator("button:not([role=tab])").count(), 0);
    for (const name of ["Design", "Ana Martins"]) {
      const label = await tab(name).boundingBox();
      const close = await b("Fechar aba " + name).boundingBox();
      assert(Math.abs(close.x - label.x - label.width) < 1);
      assert(Math.abs(close.y + close.height / 2 - label.y - label.height / 2) < 1);
      assert(close.width >= (mobile ? 44 : 24));
      if (mobile) assert(close.height >= 44 && label.height >= 44);
    }
    await tab("Design").click();
    assert.match(await p.locator(".ProseMirror").innerText(), /Teste de abas/);
    await p.locator(".ProseMirror").focus();
    // Chromium can focus the editor before ProseMirror restores its DOM caret.
    await p.waitForFunction(() => {
      const selection = document.getSelection();
      return selection?.isCollapsed && selection.anchorOffset === 2 &&
        document.querySelector(".ProseMirror p")?.contains(selection.anchorNode);
    });
    await p.keyboard.insertText("!");
    assert.equal(await p.locator(".ProseMirror p").first().innerText(), firstLine.slice(0,2)+"!"+firstLine.slice(2));
    await tab("Design").press("ArrowRight");
    assert.equal(
      await tab("Ana Martins").getAttribute("aria-selected"),
      "true",
    );
    await b(mobile ? "Concluir" : "Fechar painel").click();
    if (mobile) await b("Ana Martins").click();
    else await b("Ana Martins").dblclick();
    if (!mobile) {
      await tab("Design").dragTo(tab("Ana Martins"), {
        targetPosition: { x: 75, y: 12 },
      });
      assert.deepEqual(await p.getByRole("tab").allTextContents(), [
        "Ana Martins",
        "Design",
      ]);
      assert.equal(
        await tab("Ana Martins").getAttribute("aria-selected"),
        "true",
      );
    }
    await p.waitForTimeout(500);
    await p.reload();
    await tab("Ana Martins").waitFor();
    assert.equal(await p.getByRole("tab").count(), 2);
    assert.equal(await p.locator(".ProseMirror").count(), 1);
    await checkVisibleIcons(p);
    await p.screenshot({ path: "dist/test-artifacts/tabs-" + width + ".png" });
    if (!mobile) {
      assert.deepEqual(await p.getByRole("tab").allTextContents(), [
        "Ana Martins",
        "Design",
      ]);
      await tab("Design").click({ button: "middle" });
      assert.equal(
        await tab("Ana Martins").getAttribute("aria-selected"),
        "true",
      );
      assert.equal(await p.getByRole("tab").count(), 1);
      await b("Abrir em nova aba").click();
      await p.getByLabel("Busca", { exact: true }).fill("Design");
      await p.keyboard.press("Enter");
      await tab("Design").waitFor();
      await tab("Ana Martins").click();
      await tab("Ana Martins").click({ button: "middle" });
    } else await b("Fechar aba Ana Martins").click();
    assert.equal(await tab("Design").getAttribute("aria-selected"), "true");
    await b("Fechar aba Design").click();
    if (mobile) await b("Projetos").click();
    await p.locator(".detail").waitFor({ state: "detached" });
    await b("Ana Martins").waitFor();
    if (!mobile) {
      await b("Design").dblclick();
      for (const name of [
        "Ana Martins",
        "Briefing",
        "Tipografia",
        "Contraste",
      ]) {
        await b("Abrir em nova aba").click();
        await p.getByLabel("Busca", { exact: true }).fill(name);
        await p.keyboard.press("Enter");
        await tab(name).waitFor();
      }
      const strip = p.locator(".tab-track");
      const rect = await strip.boundingBox();
      const color = () =>
        strip.evaluate(
          (el) =>
            getComputedStyle(el, "::-webkit-scrollbar-thumb").backgroundColor,
        );
      const invisible = "rgba(0, 0, 0, 0)";
      await p.mouse.move(rect.x + 32, rect.y + 12);
      await p.waitForTimeout(850);
      assert.equal(await color(), invisible);
      const initial = await strip.evaluate((el) => el.scrollLeft);
      assert(initial > 0);
      await p.mouse.wheel(0, -100);
      await p.waitForTimeout(200);
      assert((await strip.evaluate((el) => el.scrollLeft)) < initial);
      assert.notEqual(await color(), invisible);
      await p.waitForTimeout(750);
      assert.equal(await color(), invisible);
      await p.mouse.move(rect.x + 32, rect.y + rect.height - 6);
      await p.waitForTimeout(200);
      assert.notEqual(await color(), invisible);
      assert.equal(
        await strip.evaluate(
          (el) => getComputedStyle(el, "::-webkit-scrollbar").height,
        ),
        "4px",
      );
      assert.deepEqual(await strip.boundingBox(), rect);
    }
    console.log("OK", width);
    await p.close();
  }
} finally {
  await browser.close();
}

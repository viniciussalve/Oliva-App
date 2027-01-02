import { openSampleBoard } from "./chromium.mjs";
import { readFile } from "node:fs/promises";
import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import { checkVisibleIcons } from "./icons.mjs";
const browser = await chromium.launch(process.env.CHROMIUM_PATH ? {executablePath:process.env.CHROMIUM_PATH} : {channel:"msedge"});
try {
  for (const width of [1158, 320, 390, 412]) {
    const phone = width < 700;
    const p = await browser.newPage({
      viewport: { width, height: 900 },
      offline: true,
      hasTouch: phone,
      isMobile: phone,
      reducedMotion: "reduce",
    });
    p.setDefaultTimeout(3000);
    const errors = [];
    p.on("pageerror", (e) => {
      errors.push(e);
      console.error(e);
    });
    const b = (name) => p.getByRole("button", { name, exact: true }),
      row = (name) => p.locator('.tree .node-name[title="' + name + '"]'),
      key = (k) => p.keyboard.press(k),
      shot = (name) => p.screenshot({ path: "dist/test-artifacts/" + name + ".png" }),
      rows = () => p.locator(".tree .node-name").allTextContents();
    await openSampleBoard(p);
    await row("Organização").first().waitFor();
    if (phone) {
      const c = await p.context().newCDPSession(p),
        a = await row("Organização").boundingBox();
      await c.send("Input.dispatchTouchEvent", {
        type: "touchStart",
        touchPoints: [{ x: a.x + 8, y: a.y + 12 }],
      });
      await p.waitForTimeout(520);
      await c.send("Input.dispatchTouchEvent", {
        type: "touchEnd",
        touchPoints: [],
      });
      await p.locator(".batch-bar").waitFor();
      await row("Espaços").tap();
      assert.equal(
        await p.locator(".batch-bar strong").textContent(),
        "2 itens",
      );
      await shot("selection-" + width);
      await b("Copiar").tap();
      await b("Ações de Encontros").tap();
      await b("Colar abaixo").tap();
      assert.equal(await row("Espaços").count(), 2);
      await row("Encontros").tap();
      await p.locator(".detail").waitFor();
    } else {
      await row("Paleta de cores").click();
      assert.equal(await p.locator(".detail").count(), 0);
      await row("Briefing").click({ modifiers: ["Control"] });
      await shot("selection");
      await key("Control+c");
      await row("Lançamento").click();
      await key("Control+v");
      const all = await rows();
      assert.deepEqual(
        all.slice(all.indexOf("Lançamento") + 1, all.indexOf("Lançamento") + 3),
        ["Briefing", "Paleta de cores"],
      );
      await key("Control+z");
      assert.equal(await row("Briefing").count(), 1);
      await key("Control+y");
      assert.equal(await row("Briefing").count(), 2);
      await key("Control+z");
      await b("Expandir Pesquisa").click();
      await row("Entrevistas").click();
      await row("Pesquisa").click({ modifiers: ["Control"] });
      await key("Control+d");
      assert.equal(await row("Pesquisa").count(), 2);
      assert.equal(await row("Entrevistas").count(), 2);
      await key("Control+z");
      await row("Briefing").click();
      await row("Síntese").click({ modifiers: ["Shift"] });
      assert.equal(await p.locator(".entry.chosen").count(), 4);
      await key("Delete");
      await p.locator(".confirm").click();
      assert.equal(await row("Pesquisa").count(), 0);
      await key("Control+z");
      await row("Briefing").click();
      await row("Entrevistas").click({ modifiers: ["Control"] });
      await row("Briefing").dragTo(row("Exposição"));
      assert.deepEqual(
        (await rows()).slice(
          (await rows()).indexOf("Abertura") + 1,
          (await rows()).indexOf("Abertura") + 3,
        ),
        ["Briefing", "Entrevistas"],
      );
      await key("Control+z");
      console.log("OK lote");
      await b("Opções da coluna Projetos").click();
      await p.getByText("Salvar como modelo", { exact: true }).click();
      await p.locator("dialog input").fill("Estudo");
      await key("Enter");
      async function column(n) {
        await b("Nova coluna").click();
        await b("Começar em branco").click();
        await p.locator(".column-title").fill(n);
        await key("Enter");
      }
      await column("A");
      await shot("models");
      await checkVisibleIcons(p);
      await b("Nova coluna").click();
      await b(/^Modelo Estudo, [0-9]+ itens$/).click();
      assert.equal(await row("Briefing").count(), 2);
      await key("Control+z");
      await b("Nova coluna").click();
      await b(/^Modelo Estudo, [0-9]+ itens$/).click();
      await column("B");
      await b("Nova coluna").click();
      await b(/^Modelo Estudo, [0-9]+ itens$/).click();
      assert.equal(await row("Briefing").count(), 3);
      await column("C");
      await b("Nova coluna").click();
      await b("Renomear modelo Estudo").click();
      await p.locator("dialog input").fill("Mapa");
      await key("Enter");
      await p.waitForTimeout(650);
      await p.reload();

      await b("Nova coluna").click();
      await b("Excluir modelo Mapa").click();
      await p.locator(".confirm").click();
      await b("Modelo Projeto, 7 itens").click();
      await row("Objetivo").waitFor();
      console.log("OK modelos");
      await row("Objetivo").dblclick();
      const ed = p.locator(".ProseMirror");
      await ed.focus();
      await key("Alt+F10");
      await p.locator(".ol-toolbar").waitFor();
      for (const sel of [
        ".detail",
        ".who textarea",
        ".ol-toolbar",
        ".ProseMirror",
      ])
        assert.equal(await p.locator(sel).count(), 1);
      await key("Escape");
      await ed.click();
      for (const link of [
        "https://github.com/obsidianmd/pele",
        "https://open.spotify.com/track/example",
        "https://www.figma.com/design/example",
        "https://youtu.be/abcdefghijk",
        "https://example.org/test",
      ]) {
        await ed.evaluate((el, url) => {
          const d = new DataTransfer();
          d.setData("text/plain", url);
          el.dispatchEvent(
            new ClipboardEvent("paste", {
              bubbles: true,
              cancelable: true,
              clipboardData: d,
            }),
          );
        }, link);
      }
      await p.waitForTimeout(600);
      assert.equal(await p.locator(".ref-card a").count(), 5);
      await checkVisibleIcons(p);
      await shot("cards");
      assert.equal(await p.locator("iframe").count(), 0);
      await b("Carregar vídeo").click();
      await p.locator("iframe").waitFor();
      assert.equal(await p.locator(".ref-card a").count(), 5);
      await p.reload();
      await p.locator(".ref-card a").first().waitFor();
      assert.equal(await p.locator(".ref-card a").count(), 5);
      await b("Duplicar item").click();
      await p.locator(".ref-card a").first().waitFor();
      assert.equal(await p.locator(".ref-card").count(), 5);
      await b("Fechar painel").click();
      await p.locator(".detail").waitFor({ state: "detached" });
      await b("Opções da coluna Projeto").click();
      await p.getByText("Salvar como modelo", { exact: true }).click();
      await p.locator("dialog input").fill("Restaurado");
      await key("Enter");
      await b(/Opções do espaço$/).click();
      const wait = p.waitForEvent("download");
      await b("Exportar backup").click();
      const bytes = await readFile(await (await wait).path());
      await b(/Opções do espaço$/).click();
      await p.locator(".app>input[type=file]").setInputFiles({
        name: "teste.json",
        mimeType: "application/json",
        buffer: bytes,
      });
      await b("Importar").click();
      await row("Objetivo").first().dblclick();
      await p.locator(".ref-card a").first().waitFor();
      assert.equal(await p.locator(".ref-card").count(), 5);
      await b("Fechar painel").click();
      await b("Nova coluna").click();
      await b("Começar em branco").click();
      await p.locator(".column-title").fill("Teste");
      await key("Enter");
      await b("Nova coluna").click();
      await b("Modelo Restaurado, 8 itens").waitFor();
      console.log("OK cartões e backup");
    }
    assert.deepEqual(errors, []);
    await p.close();
    console.log("OK", width);
  }
} finally {
  await browser.close();
}

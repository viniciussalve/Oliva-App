import { openSampleBoard } from "./chromium.mjs";
import assert from "node:assert/strict";
import { chromium } from "playwright-core";

const browser = await chromium.launch(process.env.CHROMIUM_PATH
  ? { executablePath: process.env.CHROMIUM_PATH } : { channel: "msedge" });
try {
  for (const width of [1180, 320]) {
    const p = await browser.newPage({
      viewport: { width, height: 800 },
      colorScheme: width === 320 ? "dark" : "light",
      isMobile: width === 320, hasTouch: width === 320,
    });
    p.setDefaultTimeout(4000);
    const button = name => p.getByRole("button", {name, exact:true});
    await openSampleBoard(p);
    const item = button("Hierarquia visual");
    if (width === 320) {
      await button("Referências").tap();
      await item.tap();
    }
    else await item.dblclick();
    const editor = p.locator(".ProseMirror");
    await editor.click();
    await p.keyboard.insertText("Minha primeira nota aqui");
    const checkWritingFocus = async () => {
      const { focused, outlineStyle, caretColor } = await editor.evaluate(el => {
        const { outlineStyle, caretColor } = getComputedStyle(el);
        return { focused: el === document.activeElement, outlineStyle, caretColor };
      });
      assert(focused);
      assert.equal(outlineStyle, "none");
      assert.notEqual(caretColor, "rgba(0, 0, 0, 0)");
    };
    await checkWritingFocus();
    assert.equal(await p.locator(".note-footer").count(), 0);
    await p.keyboard.press("Control+Shift+ArrowLeft");
    await button("Negrito").click();
    await editor.locator("strong").filter({ hasText: "aqui" }).waitFor();
    await editor.evaluate(el => {
      const clipboardData = new DataTransfer();
      clipboardData.setData("text/plain", "https://example.org/");
      el.dispatchEvent(new ClipboardEvent("paste", {clipboardData, bubbles:true, cancelable:true}));
    });
    assert.equal(await editor.locator("a").textContent(), "aqui");
    assert.equal(await editor.innerText(), "Minha primeira nota aqui");
    await p.keyboard.press("Escape");
    await p.keyboard.press("Alt+F10");
    await button("Negrito").waitFor();
    await p.keyboard.press("Escape");
    assert(await editor.evaluate(el => el === document.activeElement));
    await p.locator(".detail").screenshot({path:"dist/test-artifacts/notes-" + width + ".png"});
    const menu = p.getByRole("listbox", {name:"Comandos da nota"});
    await p.keyboard.press("Control+End");
    await p.keyboard.press("Enter");
    await p.keyboard.insertText("/");
    await menu.waitFor();
    await p.locator(".detail").screenshot({path:"dist/test-artifacts/commands-" + width + ".png"});
    await p.keyboard.press("ArrowDown");
    await p.keyboard.press("Enter");
    await p.keyboard.insertText("Revisar");
    await editor.locator("ul[data-type=taskList]").getByText("Revisar").waitFor();
    await p.keyboard.press("Enter");
    await p.keyboard.press("Enter");
    await p.keyboard.insertText("/titulo");
    const heading = menu.getByRole("option", {name:"Título"});
    if (width === 320) await heading.tap();
    else await heading.click();
    await p.keyboard.insertText("Resumo");
    await editor.locator("h2").filter({hasText:"Resumo"}).waitFor();
    await p.keyboard.press("Enter");
    await p.keyboard.insertText("/");
    await p.keyboard.press("Escape");
    await menu.waitFor({state:"hidden"});
    await p.keyboard.insertText("lista");
    assert.equal(await menu.count(), 0);
    assert.equal((await editor.innerText()).trimEnd().split("\n").at(-1), "/lista");
    await p.keyboard.press("Enter");
    await p.keyboard.insertText("dia/mês");
    assert.equal(await menu.count(), 0);
    await p.keyboard.press("Control+a");
    await p.keyboard.press("Backspace");
    await p.keyboard.insertText("/citacao");
    await p.keyboard.press("Enter");
    await p.keyboard.insertText("A simplicidade é o último grau de sofisticação.");
    await p.keyboard.press("Enter");
    await p.keyboard.press("Enter");
    await p.keyboard.insertText("/codigo");
    await p.keyboard.press("Enter");
    await p.keyboard.insertText("if (ativo) {\n  salvar();\n}");
    await p.keyboard.press("Enter");
    await p.keyboard.insertText("/lista");
    assert.equal(await menu.count(), 0);
    await p.keyboard.press("Control+Enter");
    await p.keyboard.insertText("Fim da nota.");
    await p.locator('.app[data-status="Salvo"]').waitFor();
    await p.reload();
    await editor.locator("blockquote").waitFor();
    assert.match(await editor.locator("blockquote").innerText(), /simplicidade/);
    assert.equal(await editor.locator("pre code").textContent(), "if (ativo) {\n  salvar();\n}\n/lista");
    await editor.locator(":scope > p").filter({hasText:"Fim da nota."}).waitFor();
    await p.evaluate(()=>Object.defineProperty(navigator,"clipboard",{value:{
      writeText:async text=>{window.copied=text},
    }}));
    await button("Copiar código").click();
    assert.equal(await p.evaluate(()=>window.copied),await editor.locator("pre code").textContent());
    await button("Modo de escrita").click();
    await button("Sair do modo de escrita").waitFor();
    await checkWritingFocus();
    await p.locator(".detail").screenshot({path:"dist/test-artifacts/blocks-" + width + ".png"});
    await p.keyboard.press("Escape");
    await button("Modo de escrita").waitFor();
    await editor.focus();
    await p.keyboard.press("Control+End");
    await p.keyboard.insertText(" Salvar");
    await p.keyboard.insertText(" tudo");
    await p.locator('.app[data-status="Salvo"]').waitFor();
    await p.reload();
    await editor.getByText(/Salvar tudo/).waitFor();
    await p.close();
  }
} finally {
  await browser.close();
}

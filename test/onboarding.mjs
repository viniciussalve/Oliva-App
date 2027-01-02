import assert from "node:assert/strict";
import { launchChromium } from "./chromium.mjs";
import { suggestEmoji } from "../src/model.js";

const browser = await launchChromium();
const url = new URL("../dist/index.html", import.meta.url).href;
const errors = [];
const button = (root, name) => root.getByRole("button", { name, exact: true });
const guide = page => page.getByRole("dialog", { name: "Guia do Oliva", exact: true });
const field = (page, name) => page.getByRole("textbox", { name, exact: true });
const radio = (page, name) => guide(page).getByRole("radio", { name, exact: true });
const saved = page => page.locator('.app[data-status="Salvo"]').waitFor();
async function fresh(width = 1158, height = 780, touch = false) {
  const context = await browser.newContext({
    viewport: { width, height },
    offline: true,
    hasTouch: touch,
    isMobile: touch,
    colorScheme: touch ? "dark" : "light",
    reducedMotion: touch ? "reduce" : "no-preference",
  });
  const page = await context.newPage();
  page.setDefaultTimeout(4500);
  page.on("pageerror", error => errors.push(error.message));
  await page.goto(url);
  await guide(page).waitFor();
  return page;
}
async function menu(page, name) {
  await page.locator(".workspace-name").click();
  await button(page.locator("dialog"), name).click();
}
async function state(page) {
  return page.evaluate(async () => {
    const db = await new Promise((resolve, reject) => {
      const request = indexedDB.open("keyval-store");
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const get = key => new Promise((resolve, reject) => {
      const request = db.transaction("keyval").objectStore("keyval").get(key);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const catalog = await get("oliva-spaces-v2");
    const spaces = await Promise.all(catalog.spaces.map(s => get("oliva-book:" + s.id)));
    db.close();
    return spaces;
  });
}
async function visibleAction(page, name) {
  const box = await button(guide(page), name).boundingBox();
  assert(box && box.height >= 44 && box.y >= 0 && box.y + box.height <= page.viewportSize().height + 1, name);
  assert(await guide(page).locator(".sheet-scroll").evaluate(el => el.scrollWidth <= el.clientWidth));
}

// The last step mounts on the new board. It must still use the same surface,
// with the same placement, heading, scrolling area and persistent footer.
async function frame(page, step) {
  const sheet = guide(page);
  assert.match(await sheet.getByRole("status").first().textContent(), new RegExp(`^Etapa ${step} de 4`));
  assert.equal(await sheet.locator(".guide-progress i[data-current]").count(), 1);
  assert.equal(await sheet.locator(".sheet-scroll p").count(), 0);
  return sheet.evaluate(dialog => {
    const style = getComputedStyle(dialog);
    const heading = dialog.querySelector("header h2");
    const footer = dialog.querySelector(".sheet-body > .guide-actions");
    return {
      width: dialog.offsetWidth, left: dialog.offsetLeft, radius: style.borderRadius,
      background: getComputedStyle(dialog, "::backdrop").backgroundColor,
      heading: getComputedStyle(heading).fontSize, inset: getComputedStyle(footer).paddingLeft,
      anchor: dialog.closest(".mobile") ? innerHeight - dialog.offsetTop - dialog.offsetHeight
        : Math.round(dialog.offsetTop + dialog.offsetHeight / 2),
    };
  });
}

// Freeze the real animations together and reverse them before they finish.
async function transition(page, action) {
  return button(guide(page), action).evaluate(async button => {
    button.click();
    await new Promise(requestAnimationFrame);
    const dialog = document.querySelector("dialog.onboarding");
    const flights = dialog.getAnimations({ subtree: true });
    const size = flights.find(a => a.id === "guide-size");
    const page = flights.find(a => a.id === "guide-page");
    if (!size || !page) throw Error("Transição do guia ausente");
    const duration = size.effect.getTiming().duration;
    for (const a of [size, page]) {
      a.pause();
      a.currentTime = duration * 0.2;
    }
    return {
      count: flights.filter(a => a.id.startsWith("guide-")).length,
      sync: duration === page.effect.getTiming().duration &&
        size.effect.getTiming().easing === page.effect.getTiming().easing,
      direction: Math.sign(parseFloat(page.effect.getKeyframes()[0].translate)),
      start: parseFloat(size.effect.getKeyframes()[0].height),
      midway: dialog.querySelector(".sheet-body").offsetHeight,
    };
  });
}

try {
  {
    const p = await fresh(390, 844, true);
    await p.emulateMedia({ reducedMotion: "no-preference" });
    const headingSize = () => guide(p).locator("h2").evaluate(el => getComputedStyle(el).fontSize);
    assert.equal(await headingSize(), "21px");
    const folder = await p.locator(".guide-scene .space-folder").first().elementHandle();
    const next = await transition(p, "Começar");
    assert.equal(await folder.evaluate(node => node.isConnected), true);
    assert.equal(next.direction, 1);
    assert(next.sync);
    await field(p, "Nome do espaço").fill("Ideias");
    const template = await transition(p, "Continuar");
    assert.equal(template.start, next.midway);
    assert(template.sync && template.midway > template.start);
    const back = await transition(p, "Voltar");
    assert.equal(back.count, 2);
    assert.equal(back.direction, -1);
    assert.equal(back.start, template.midway);
    assert.equal(await field(p, "Nome do espaço").inputValue(), "Ideias");
    await p.context().close();
    console.log("OK continuidade visual do guia e reversão entre etapas");
  }
  {
    const p = await fresh();
    const originalFrame = await frame(p, 1);
    assert.equal(originalFrame.heading, "24px");
    const initial = await state(p);
    const key = name => p.keyboard.press(name);
    assert.equal(await p.evaluate(() => document.activeElement.innerText), "Começar");
    await key("Shift+Tab");
    assert(await button(guide(p), "Usar exemplos").evaluate(e => e.matches(":focus-visible")));
    await key("Shift+Tab");
    assert(await button(guide(p), "Fechar guia").evaluate(e => e.matches(":focus-visible")));
    await key("Tab");
    await key("Tab");
    await key("Enter");
    const space = field(p, "Nome do espaço");
    assert(await space.evaluate(el => el === document.activeElement));
    assert.deepEqual(await frame(p, 2), originalFrame);
    for (const name of ["Voltar", "Continuar"]) {
      const arrow = button(guide(p), name);
      assert.equal(await arrow.innerText(), "");
      assert(await arrow.locator("svg").isVisible());
      await visibleAction(p, name);
    }
    await space.fill("  ");
    assert(await button(guide(p), "Continuar").isDisabled());
    assert.equal(await space.getAttribute("aria-invalid"), "true");
    await button(guide(p), "Voltar").click();
    await key("Enter");
    await space.fill("  Horta de casa  ");
    assert.equal(await guide(p).locator(".folder-paper.front strong").innerText(), "Horta de casa");
    await key("Enter");
    await radio(p, "Em branco").waitFor();
    assert.equal(await guide(p).getByRole("radio").count(), 7);
    assert.deepEqual(await frame(p, 3), originalFrame);
    assert.equal(await guide(p).locator(".guide-preview input").count(), 1);
    await key("Tab");
    assert(await radio(p, "Em branco").evaluate(e => e === document.activeElement));
    await key("ArrowDown");
    assert(await radio(p, "Projeto").isChecked());
    assert.equal(await p.locator(".guide-preview li").count(), 7);
    await field(p, "Nome da coluna").fill("Cultivo");
    await button(guide(p), "Voltar").click();
    assert.equal(await space.inputValue(), "  Horta de casa  ");
    await key("Enter");
    assert(await radio(p, "Projeto").isChecked());
    assert.equal(await field(p, "Nome da coluna").inputValue(), "Cultivo");
    assert.deepEqual(await state(p), initial);
    await field(p, "Nome da coluna").press("Enter");
    await button(guide(p), "Abrir primeiro item").waitFor();
    assert.deepEqual(await frame(p, 4), originalFrame);
    assert(await button(guide(p), "Abrir Objetivo").isVisible());
    const spaces = await state(p);
    assert.equal(spaces.length, 1);
    assert.equal(spaces[0].book.name, "Horta de casa");
    assert.equal(spaces[0].book.cols.length, 1);
    const [col] = spaces[0].book.cols;
    assert.equal(col.title, "Cultivo");
    assert.equal(col.emoji, "🚀");
    assert.deepEqual(col.items[2].items.map(n => n.title), ["A fazer", "Em andamento", "Concluído"]);
    await key("Enter");
    await p.locator(".editor-hint").waitFor();
    assert.equal(await field(p, "Nome do item").inputValue(), "Objetivo");
    await button(p, "Fechar dica").click();
    await p.keyboard.insertText("Colher manjericão");
    await saved(p);
    await p.reload();
    await p.locator(".ProseMirror").waitFor();
    assert.equal(await p.locator(".ProseMirror").innerText(), "Colher manjericão");
    assert.equal(await p.locator(".editor-hint, .onboarding").count(), 0);
    await button(p, "Fechar painel").click();
    await saved(p);
    const savedNote = (await state(p))[0].book;
    await menu(p, "Guia do Oliva");
    await button(guide(p), "Conhecer o quadro").click();
    await button(guide(p), "Abrir Objetivo").dblclick();
    await p.locator(".editor-hint").waitFor();
    await button(p, "Fechar painel").click();
    await saved(p);
    const before = await state(p);
    assert.deepEqual(before[0].book, savedNote);
    await menu(p, "Guia do Oliva");
    await button(guide(p), "Conhecer o quadro").click();
    await button(guide(p), "Concluir").click();
    await p.locator(".workspace-name:focus").waitFor();
    assert.deepEqual(await state(p), before);
    await menu(p, "Guia do Oliva");
    await button(guide(p), "Criar novo espaço").click();
    await space.fill("Espaço independente");
    await key("Enter");
    await radio(p, "Pesquisa").check();
    await button(guide(p), "Criar espaço").click();
    await button(guide(p), "Concluir").click();
    const after = await state(p);
    assert.equal(after.length, 2);
    assert.deepEqual(after[0], before[0]);
    assert.equal(after[1].book.cols[0].items[0].title, "Pergunta");
    await p.context().close();
    console.log("OK teclado, prévia, modelo, edição, recarga e guia sem sobrescrever o espaço");
  }
  {
    const p = await fresh(320, 568, true);
    const tap = name => button(guide(p), name).tap();
    const originalFrame = await frame(p, 1);
    assert.equal(originalFrame.anchor, 0);
    assert.equal(originalFrame.width, 320);
    await visibleAction(p, "Importar backup");
    await tap("Começar");
    await field(p, "Nome do espaço").fill("Pessoal");
    assert.deepEqual(await frame(p, 2), originalFrame);
    await tap("Continuar");
    assert.deepEqual(await frame(p, 3), originalFrame);
    await visibleAction(p, "Criar espaço");
    assert.equal(await p.locator(".onboarding").evaluate(el => el.getAnimations({ subtree: true }).length), 0);
    await field(p, "Nome da coluna").fill(" ");
    assert(await button(guide(p), "Criar espaço").isDisabled());
    await field(p, "Nome da coluna").fill("Viagens");
    await tap("Criar espaço");
    await button(guide(p), "Criar primeiro item").waitFor();
    await visibleAction(p, "Criar primeiro item");
    assert.deepEqual(await frame(p, 4), originalFrame);
    await visibleAction(p, "Adicionar item em Viagens");
    await p.setViewportSize({ width: 812, height: 320 });
    await visibleAction(p, "Criar primeiro item");
    await visibleAction(p, "Adicionar item em Viagens");
    await p.setViewportSize({ width: 320, height: 568 });
    await tap("Adicionar item em Viagens");
    await p.locator(".editor-hint").waitFor();
    assert(await field(p, "Nome do item").evaluate(el => el === document.activeElement));
    await button(p, "Concluir").tap();
    await saved(p);
    const [{ book }] = await state(p);
    assert.equal(book.cols[0].emoji, suggestEmoji("Viagens"));
    assert.equal(book.cols[0].items.length, 0);
    await menu(p, "Espaços");
    await button(p, "Guia do Oliva").tap();
    assert.deepEqual(await frame(p, 1), originalFrame);
    await tap("Criar novo espaço");
    await field(p, "Nome do espaço").fill("Estudos");
    await tap("Continuar");
    await radio(p, "Planejamento").tap();
    await tap("Criar espaço");
    await tap("Concluir");
    await menu(p, "Espaços");
    await button(p, "Pessoal").waitFor();
    assert(await button(p, "Estudos").isVisible());
    assert(await button(p, "Estudos").evaluate(el => {
      const time = document.getElementById(el.getAttribute("aria-describedby"));
      return el.innerText === "Estudos" && !!time?.dateTime && !el.contains(time);
    }));
    await p.context().close();
    console.log("OK toque, movimento reduzido, coluna em branco, rascunho e página Espaços");
  }
  {
    const p = await fresh(800, 480);
    const original = await state(p);
    const upload = async object => {
      const chooser = p.waitForEvent("filechooser");
      await button(guide(p), "Importar backup").click();
      await (await chooser).setFiles({
        name: "meu-backup.json", mimeType: "application/json",
        buffer: Buffer.from(JSON.stringify(object)),
      });
    };
    await upload({ invalid: true });
    await guide(p).getByRole("alert").waitFor();
    const backup = { ...original[0].book, name: "Do backup" };
    await upload(backup);
    const confirmation = p.getByRole("dialog", { name: "Importar backup?" });
    await confirmation.locator(".sheet-body > .guide-actions").waitFor();
    assert.match(await confirmation.innerText(), /substituirá o conteúdo/);
    await button(p, "Cancelar").click();
    await guide(p).waitFor();
    assert.deepEqual(await state(p), original);
    await upload(backup);
    await button(p, "Importar").click();
    await saved(p);
    assert.equal((await state(p))[0].book.name, backup.name);
    await p.context().close();
    console.log("OK backup inválido, cancelamento e restauração");
  }
  {
    const p = await fresh();
    await button(guide(p), "Começar").click();
    await button(guide(p), "Continuar").click();
    const other = await p.context().newPage();
    other.setDefaultTimeout(4500);
    await other.goto(url);
    await menu(other, "Renomear espaço");
    const input = other.locator(".field input");
    await input.fill("Edição em outra janela");
    await input.press("Enter");
    await saved(other);
    await button(guide(p), "Criar espaço").click();
    await guide(p).getByRole("alert").filter({hasText:"outra janela"}).waitFor();
    assert(await button(guide(p), "Criar espaço").isEnabled());
    await p.keyboard.press("Escape");
    await guide(p).waitFor({ state: "detached" });
    await p.reload();
    await button(p, /Edição em outra janela · Opções do espaço/).waitFor();
    assert.equal(await guide(p).count(), 0);
    assert.equal((await state(p)).length, 1);
    await other.close();
    await p.context().close();
    console.log("OK proteção contra alterações concorrentes e saída pelo teclado");
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}

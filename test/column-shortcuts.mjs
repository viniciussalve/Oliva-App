import assert from "node:assert/strict";
import { chromium, _electron } from "playwright-core";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const dir = mkdtempSync(join(tmpdir(), "oliva-columns-"));
const desktop = process.env.OLIVA_ELECTRON;
const app = desktop
  ? await _electron.launch({
      executablePath: desktop,
      args: [
        resolve("desktop/main.cjs"),
        "--user-data-dir=" + dir,
        "--no-sandbox",
        "--disable-gpu",
        ...(process.platform === "linux" && !process.env.DISPLAY
          ? ["--ozone-platform=headless"]
          : []),
      ],
    })
  : await chromium.launch(
      process.env.CHROMIUM_PATH
        ? { executablePath: process.env.CHROMIUM_PATH }
        : { channel: "msedge" },
    );
try {
  const p = desktop
    ? await app.firstWindow()
    : await app.newPage({ viewport: { width: 1250, height: 790 } });
  p.setDefaultTimeout(4500);
  if (desktop) await p.setViewportSize({ width: 1250, height: 790 });
  else await p.emulateMedia({ reducedMotion: "reduce" });
  const button = (name) => p.getByRole("button", { name, exact: true });
  if (desktop) await button("Usar exemplos").click();
  else await p.goto(new URL("../dist/index.html", import.meta.url).href);
  const cols = p.locator(".board .card");
  const ids = () =>
    cols.evaluateAll((nodes) => nodes.map((n) => n.dataset.col));
  const select = (i) => cols.nth(i).locator("header h2").click();
  const key = (k) => p.keyboard.press("Control+" + k);
  await select(0);
  const [a, b, c] = await ids();
  await key("r");
  await p
    .getByText(/Copie uma coluna/)
    .first()
    .waitFor();
  await button("Guia do estúdio").hover();
  await button("Fixar Guia do estúdio").click();
  await button("Recolher Organização").click();
  await select(0);
  await key("d");
  assert.equal(await cols.count(), 4);
  const clone = (await ids())[1];
  assert.notEqual(a, clone);
  assert.equal(await button("Desafixar Guia do estúdio").count(), 2);
  if (!desktop)
    assert.equal(
      await p.evaluate(
        () =>
          document
            .getAnimations()
            .filter((animation) => animation.id === "column-action").length,
      ),
      0,
    );
  assert.equal(await cols.nth(1).getAttribute("data-focus-col"), "true");
  await cols
    .nth(1)
    .getByRole("button", { name: "Expandir Organização" })
    .waitFor();
  await key("z");
  assert.deepEqual(await ids(), [a, b, c]);
  await key("Shift+z");
  assert.deepEqual(await ids(), [a, clone, b, c]);
  await key("z");
  await select(0);
  await key("c");
  await select(1);
  await key("v");
  const copy = (await ids())[2];
  assert.deepEqual(await ids(), [a, b, copy, c]);
  assert.notEqual(copy, a);
  await key("z");
  await select(0);
  await key("x");
  await key("v");
  assert.deepEqual(await ids(), [a, b, c]);
  assert.equal(await p.locator("[data-column-cut]").count(), 0);
  await select(0);
  await key("x");
  await select(2);
  await p.locator("[data-column-cut]").waitFor();
  await p.keyboard.press("Escape");
  assert.equal(await p.locator("[data-column-cut]").count(), 0);
  await select(0);
  await key("x");
  await select(2);
  await key("v");
  assert.deepEqual(await ids(), [b, c, a]);
  await key("z");
  assert.deepEqual(await ids(), [a, b, c]);
  await select(0);
  await key("c");
  await select(1);
  await key("r");
  await button("Cancelar").click();
  await button("Briefing").waitFor();
  assert.deepEqual(await ids(), [a, b, c]);
  await key("r");
  await button("Substituir conteúdo").click();
  assert.deepEqual(await ids(), [a, b, c]);
  assert.equal(await cols.nth(1).locator("h2").innerText(), "Projetos");
  assert.equal(await button("Desafixar Guia do estúdio").count(), 2);
  await cols
    .nth(1)
    .getByRole("button", { name: "Expandir Organização" })
    .waitFor();
  await key("z");
  await button("Briefing").dblclick();
  await p.locator(".ProseMirror").click();
  await p.keyboard.insertText("Texto preservado");
  await key("a");
  await key("x");
  assert.equal(await p.locator("[data-column-cut]").count(), 0);
  await button("Fechar painel").click();
  await button("Briefing").click();
  await key("d");
  assert.equal(await button("Briefing").count(), 2);
  assert.equal(await cols.count(), 3);
  await select(2);
  await key("d");
  await p.locator('.app[data-status="Salvo"]').waitFor();
  const final = await ids();
  assert.equal(final.length, 4);
  await p.reload();
  await cols.nth(3).waitFor();
  assert.deepEqual(await ids(), final);
  await select(0);
  await p.evaluate(() => document.fonts.ready);
  await button("Opções da coluna Projetos").click();
  await p.getByRole("menuitem", { name: "Copiar coluna", exact: true }).click();
  await button("Opções da coluna Estúdio").click();
  await p
    .getByRole("menuitem", { name: "Substituir conteúdo", exact: true })
    .waitFor();
  await p.screenshot({
    path: join(
      tmpdir(),
      "oliva-menu-" + (desktop ? "electron" : "browser") + ".png",
    ),
    animations: "disabled",
  });
  console.log(
    "OK atalhos, cancelamento, histórico, seleção, menu e persistência",
  );
} finally {
  await app.close();
  rmSync(dir, { recursive: true, force: true });
}

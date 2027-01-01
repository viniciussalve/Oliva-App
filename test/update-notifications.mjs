import assert from "node:assert/strict";
import { chromium } from "playwright-core";

const browser = await chromium.launch(
  process.env.CHROMIUM_PATH
    ? { executablePath: process.env.CHROMIUM_PATH }
    : { channel: "msedge" },
);
try {
  for (const [width, colorScheme] of [
    [1280, "light"],
    [400, "dark"],
    [320, "light"],
    [1158, "dark"],
  ]) {
    const p = await browser.newPage({
      viewport: { width, height: 720 },
      colorScheme,
      reducedMotion: "reduce",
    });
    p.setDefaultTimeout(5000);
    await p.addInitScript(() => {
      let state = null;
      const listeners = new Set();
      window.progress = (value) => {
        state = value;
        listeners.forEach((callback) => callback(state));
      };
      window.olivaDesktop = {
        list: async () => [],
        subscribe: () => () => {},
        onUpdateProgress(callback) {
          listeners.add(callback);
          callback(state);
          return () => listeners.delete(callback);
        },
        updates: (action) => {
          if (action?.install) {
            window.attempt = action.install;
            return Promise.reject(Error("test"));
          }
          return new Promise((resolve) => {
            window.complete = resolve;
          });
        },
      };
    });
    const shot = (name) =>
      p.screenshot({
        path: `dist/updates-${width}-${name}.png`,
        animations: "disabled",
      });
    const button = (name) => p.getByRole("button", { name, exact: true });
    const menu = p.getByRole("menu", { name: "Atualizações" });
    const update = p.getByRole("menuitem", { name: "Atualizar agora" });
    await p.goto(new URL("../dist/index.html", import.meta.url).href);
    await button("Usar exemplos").click();
    await p.evaluate(() => window.progress({ version: "1.0.29", percent: 46 }));
    await p.getByRole("button", { name: /Baixando/ }).click();
    await menu.getByRole("progressbar").waitFor();
    assert.equal(await update.count(), 0);
    await shot("progress");
    await p.keyboard.press("Escape");
    await menu.waitFor({ state: "hidden" });
    await p.evaluate(() => {
      window.progress(null);
      window.complete({
        current: "1.0.28",
        source: "GitHub Releases",
        version: "1.0.29",
        automatic: true,
      });
    });
    const badge = button("Atualização disponível");
    await badge.waitFor();
    await shot("notice");
    await badge.click();
    await update.waitFor();
    const box = await menu.boundingBox();
    assert(box.x >= 0 && box.x + box.width <= width);
    await shot("ready");
    await update.click();
    await menu.getByText(/Falha ao atualizar/).waitFor();
    assert.equal(await p.evaluate(() => window.attempt), "1.0.29");
    await shot("error");
    await menu.getByText("Verificar agora").click();
    await p.evaluate(() =>
      window.complete({
        current: "1.0.28",
        source: "GitHub Releases",
        error: "Sem conexão.",
      }),
    );
    await menu.getByText("Sem conexão.").waitFor();
    await menu.getByText("Tentar novamente").click();
    await p.evaluate(() =>
      window.complete({ current: "1.0.28", source: "GitHub Releases" }),
    );
    await menu.getByText("Oliva atualizado").waitFor();
    await shot("current");
    await p.close();
  }
} finally {
  await browser.close();
}

import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import { tmpdir } from "node:os";
import { join } from "node:path";

const browser = await chromium.launch(
  process.env.CHROMIUM_PATH
    ? { executablePath: process.env.CHROMIUM_PATH }
    : { channel: "msedge" },
);
try {
  for (const width of [1158, 320]) {
    const p = await browser.newPage({
      viewport: { width, height: 760 },
      colorScheme: width === 320 ? "dark" : "light",
    });
    p.setDefaultTimeout(4000);
    await p.addInitScript(() => {
      let notify,
        attempt = 0;
      window.olivaDesktop = {
        subscribe(cb) {
          notify = cb;
          return () => {};
        },
        list: async () => [],
        prepareChatGPT: async () => ({ label: "Meus plugins" }),
        connectChatGPT: async () => {
          notify([
            {
              id: "3",
              name: "ChatGPT Desktop",
              chatgpt: true,
              connected: false,
            },
          ]);
          return { id: "3" };
        },
        chatReady() {
          notify([
            {
              id: "3",
              name: "ChatGPT Desktop",
              chatgpt: true,
              connected: true,
            },
          ]);
        },
        createHttp: async (name) => {
          notify([{ id: "2", name, http: true, connected: false }]);
          return {
            id: "2",
            url: "http://127.0.0.1:47839/mcp",
            token: "teste-local",
          };
        },
        connectCodex: async () => {
          if (!attempt++) return { error: "missing" };
          notify([{ id: "1", name: "Codex", codex: true, connected: false }]);
          return { id: "1" };
        },
        revoke: async () => {
          notify([]);
          return true;
        },
        connected() {
          notify([{ id: "1", name: "Codex", codex: true, connected: true }]);
        },
      };
    });
    await p.goto(new URL("../dist/index.html", import.meta.url).href);
    const btn = (name) => p.getByRole("button", { name, exact: true });
    await btn("Usar exemplos").click();
    await btn("Conectar IA").click();
    const panel = p.locator(".ai-guide");
    const shot = (name) =>
      panel.screenshot({
        path: join(tmpdir(), `codex-${name}-${width}.png`),
        animations: "disabled",
      });
    await btn("Autorizar Codex").waitFor();
    await shot("setup");
    await btn("Configurar ChatGPT").click();
    await panel.getByText("Aguardando ChatGPT", { exact: true }).waitFor();
    await panel
      .getByText(/Meus plugins/)
      .first()
      .waitFor();
    assert.equal(await panel.locator("textarea,input").count(), 0);
    await shot("chatgpt");
    await p.evaluate(() => window.olivaDesktop.chatReady());
    await panel.getByText("Conectado", { exact: true }).waitFor();
    await btn("Revogar").click();
    await btn("Confirmar").click();
    await btn("Configurar ChatGPT").waitFor();
    await btn("Autorizar Codex").click();
    await panel
      .getByText(/CLI do Codex/)
      .first()
      .waitFor();
    await btn("Configuração manual").click();
    await p.locator("#client-name").fill("Local");
    await btn("Gerar configuração").waitFor();
    await btn("Voltar").click();
    await btn("Autorizar Codex").click();
    await panel.getByText("Aguardando Codex", { exact: true }).waitFor();
    assert.equal(await panel.locator("textarea").count(), 0);
    await p.evaluate(() => window.olivaDesktop.connected());
    await panel.getByText("Conectado", { exact: true }).waitFor();
    await shot("connected");
    await btn("Revogar").click();
    assert(
      await panel
        .locator(".details-scroll")
        .evaluate((el) => el.scrollWidth <= el.clientWidth),
    );
    await btn("Confirmar").click();
    await btn("Autorizar Codex").waitFor();
    await btn("Configuração manual").click();
    await btn("URL local").click();
    await panel.locator("#client-name").fill("Cliente HTTP");
    await btn("Gerar configuração").click();
    await panel.getByLabel("URL do servidor", { exact: true }).waitFor();
    assert.equal(
      await panel
        .getByLabel("Token Bearer", { exact: true })
        .getAttribute("type"),
      "password",
    );
    await shot("url");
    assert(
      await panel
        .locator(".details-scroll")
        .evaluate((el) => el.scrollWidth <= el.clientWidth),
    );
    await btn("Concluir").click();
    await panel.getByText("Cliente HTTP", { exact: true }).waitFor();
    await p.close();
    console.log("OK painel do Codex", width);
  }
} finally {
  await browser.close();
}

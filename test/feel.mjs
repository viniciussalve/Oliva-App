import { launchChromium } from "./chromium.mjs";
import assert from "node:assert/strict";
import { checkVisibleIcons } from "./icons.mjs";
const b = await launchChromium();
try {
  const p = await b.newPage({
    viewport: { width: 1158, height: 947 },
    offline: true,
  });
  p.setDefaultTimeout(4500);
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  const btn = (name) => p.getByRole("button", { name, exact: true });
  const field = p.locator(".who textarea");
  const settle = () =>
    p.evaluate(() =>
      Promise.all(
        document.getAnimations().map((a) => a.finished.catch(() => {})),
      ),
    );
  const shot = (name) =>
    p.screenshot({ path: "dist/test-artifacts/" + name + ".png", animations: "disabled" });
  await p.goto(new URL("../dist/index.html", import.meta.url).href);
  await btn("Briefing").hover();
  const fix = btn("Fixar Briefing");
  await fix.hover();
  await p.mouse.down();
  await p.waitForFunction(
    () =>
      parseFloat(
        getComputedStyle(document.querySelector(".entry [data-pin]:active"))
          .scale,
      ) < 0.95,
  );
  await p.mouse.up();
  await settle();
  assert.equal(await p.locator(".detail").count(), 0);
  assert.equal(await btn("Briefing").count(), 1);
  assert.equal(
    await p.locator(".tree").nth(1).locator(".node-name").first().innerText(),
    "Briefing",
  );
  await btn("Recolher Novo site").click();
  await btn("Desafixar Briefing").waitFor();
  await p.waitForFunction(
    () => document.querySelector(".app").dataset.status === "Salvo",
  );
  await p.reload();
  await btn("Desafixar Briefing").waitFor();
  await btn("Tipografia").hover();
  await shot("pins");
  await btn("Briefing").dblclick();
  await settle();
  assert.equal(await field.inputValue(), "Briefing");
  const gap = (a, b) =>
    p.evaluate(
      ([a, b]) =>
        Math.round(
          document.querySelector(b).getBoundingClientRect().top -
            document.querySelector(a).getBoundingClientRect().bottom,
        ),
      [a, b],
    );
  assert.equal(await p.locator(".ol-toolbar").count(), 0);
  assert.equal(await gap(".who", ".note"), 20);
  await btn("Próximo item").click();
  assert.equal(await field.inputValue(), "Novo site");
  await btn("Item anterior").click();
  assert.equal(await field.inputValue(), "Briefing");
  await btn("Novo site").last().click();
  await btn("Item anterior").click();
  assert.equal(await field.inputValue(), "Briefing");
  await btn("Próximo item").click();
  assert.equal(await field.inputValue(), "Novo site");
  await settle();
  await checkVisibleIcons(p);
  assert.equal(await gap(".note", ".structure"), 28);
  await shot("navigation");
  const pane = p.locator(".detail");
  const pos = async () => (await pane.boundingBox()).x;
  const x = await pos();
  const swipe = async (amount) => {
    await p.mouse.move(x + 245, 27);
    await p.mouse.down();
    await p.mouse.move(x + 245 + amount, 27, { steps: 8 });
    assert(Math.abs((await pos()) - x - amount) < 2);
  };
  await swipe(90);
  await p.mouse.move(x + 253, 27, { steps: 6 });
  await p.mouse.up();
  await settle();
  assert(Math.abs((await pos()) - x) < 1);
  await p.mouse.move(x + 102, 6);
  await p.mouse.down();
  await p.mouse.move(x + 342, 6, { steps: 8 });
  assert(Math.abs((await pos()) - x - 240) < 2);
  await p.mouse.up();
  await pane.waitFor({ state: "detached" });
  await btn("Desafixar Briefing").click();
  await btn("Fixar Briefing").waitFor();
  assert.equal(
    await p.locator(".branch .node-name").getByText("Briefing").count(),
    1,
  );
  await p.keyboard.press("Control+z");
  await btn("Desafixar Briefing").waitFor();
  await btn("Briefing").dblclick();
  const positions = await p.evaluate(async () => {
    const pane = document.querySelector(".detail");
    const frame = () => new Promise((r) => requestAnimationFrame(r));
    const measure = () => pane.getBoundingClientRect().left;
    await frame();
    await frame();
    const a = measure();
    document.querySelector('[aria-label="Fechar painel"]').click();
    await frame();
    const b = measure();
    document.querySelector('.entry .node-name[title="Tipografia"]').click();
    await frame();
    return [a, b, measure()];
  });
  console.log("Reversão em px", positions);
  assert(positions.every((x) => x >= 718 && x < 1158));
  await settle();
  assert.equal(await field.inputValue(), "Tipografia");
  await btn("Fechar painel").click();
  await pane.waitFor({ state: "detached" });
  await p.emulateMedia({ reducedMotion: "reduce" });
  await btn("Briefing").dblclick();
  assert.equal(await pane.evaluate((el) => el.getAnimations().length), 0);
  await btn("Próximo item").click();
  assert.equal(await field.inputValue(), "Novo site");
  await btn("Fechar painel").click();
  await pane.waitFor({ state: "detached" });
  assert.deepEqual(errors, []);
  console.log(
    "OK fixação, persistência, histórico, navegação, gesto 1:1, interrupção e movimento reduzido",
  );
} finally {
  await b.close();
}

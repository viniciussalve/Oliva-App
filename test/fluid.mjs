import { openSampleBoard } from "./chromium.mjs";
import assert from "node:assert/strict";
import { chromium } from "playwright-core";

const browser = await chromium.launch(
  process.env.CHROMIUM_PATH
    ? { executablePath: process.env.CHROMIUM_PATH }
    : { channel: "msedge" },
);
try {
  for (const width of [320, 390, 800, 1440]) {
    const mobile = width < 760;
    const reduce = width === 800;
    const page = await browser.newPage({
      viewport: { width, height: 800 },
      hasTouch: mobile,
      isMobile: mobile,
      colorScheme: width === 320 || reduce ? "dark" : "light",
      reducedMotion: reduce ? "reduce" : "no-preference",
      offline: true,
    });
    page.setDefaultTimeout(4000);
    const errors = [];
    page.on("pageerror", (error) => errors.push(error));
    const button = (name) => page.getByRole("button", { name, exact: true });
    await openSampleBoard(page);
    await button("Design").waitFor();
    if (mobile) {
      const targets = await page
        .locator(".dock button")
        .evaluateAll((buttons) =>
          buttons.map((button) => {
            const { left, right, width, height, top } =
              button.getBoundingClientRect();
            return (
              left >= 0 &&
              right <= innerWidth &&
              width >= 44 &&
              height >= 44 &&
              button.contains(
                document.elementFromPoint(left + width / 2, top + height / 2),
              )
            );
          }),
        );
      assert.deepEqual(targets, Array(5).fill(true));
      const rowMetrics = await page.locator(".entry").first().evaluate((row) => {
        const tools = [...row.querySelectorAll(".row-tools button")].map((b) => {
          const r = b.getBoundingClientRect();
          return r.width >= 44 && r.height >= 44;
        });
        return {
          height: row.getBoundingClientRect().height,
          tools,
        };
      });
      assert(rowMetrics.height >= 48, JSON.stringify(rowMetrics));
      assert(rowMetrics.tools.every(Boolean), JSON.stringify(rowMetrics));
      await button("Design").tap();
    } else {
      await page.keyboard.press("Tab");
      assert(
        await page.evaluate(
          () =>
            getComputedStyle(document.querySelector(":focus-visible"))
              .outlineStyle !== "none",
        ),
      );
      await button("Design").hover();
      await button("Marina Lopes").hover();
      const moving = await page.evaluate(() =>
        document
          .getAnimations()
          .some((a) => a.effect.pseudoElement === "::after"),
      );
      assert.equal(moving, false);
      const beforeSelect = await button("Marina Lopes").evaluate((el) => {
        const span = el.querySelector("span");
        return {
          weight: getComputedStyle(el).fontWeight,
          width: span.getBoundingClientRect().width,
        };
      });
      await button("Marina Lopes").click();
      const afterSelect = await button("Marina Lopes").evaluate((el) => {
        const span = el.querySelector("span");
        return {
          weight: getComputedStyle(el).fontWeight,
          width: span.getBoundingClientRect().width,
        };
      });
      assert.equal(afterSelect.weight, beforeSelect.weight);
      assert.equal(afterSelect.width, beforeSelect.width);
      await button("Design").dblclick();
    }
    await page.getByRole("tab", { name: "Design" }).waitFor();
    assert.equal(await page.locator(".note-footer").count(), 0);
    if (!mobile) {
      assert.equal(
        await page
          .locator(".scroll-tree")
          .first()
          .evaluate((el) => getComputedStyle(el).borderTopStyle),
        "none",
      );
      await button("Fechar painel").click();
      await page.locator(".detail").waitFor({ state: "detached" });
      await button("Alterar emoji da coluna Estúdio").click();
      const bounds = await page.evaluate(() => {
        const card = document.querySelector(".card").getBoundingClientRect();
        const menu = document.querySelector("#action-menu").getBoundingClientRect();
        return {
          leftGap: Math.round(menu.left - card.left),
          rightGap: Math.round(card.right - menu.right),
        };
      });
      assert(bounds.leftGap >= 8 && bounds.rightGap >= 8, JSON.stringify(bounds));
      await page.getByRole("menuitemradio", { name: "Alvo", exact: true }).click();
      assert.equal(
        await button("Alterar emoji da coluna Estúdio").innerText(),
        "🎯",
      );
      await page.locator('.app[data-status="Salvo"]').waitFor();
      await page.reload();
      assert.equal(
        await button("Alterar emoji da coluna Estúdio").innerText(),
        "🎯",
      );
      await button("Design").dblclick();
      await page.getByRole("tab", { name: "Design" }).waitFor();
    }
    const session = await page.context().newCDPSession(page);
    const { nodes } = await session.send("Accessibility.getFullAXTree");
    const list = nodes.find((node) => node.role.value === "tablist");
    const children = nodes.filter((node) => node.parentId === list.nodeId);
    assert.deepEqual(
      children.map((node) => node.role.value),
      ["tab"],
    );
    const close = nodes.find(
      (node) => node.name?.value === "Fechar aba Design",
    );
    assert.equal(close.parentId, list.parentId);
    const checkbox = page.getByRole("checkbox", { name: "Tarefa Reunir as referências" });
    const target = mobile ? 44 : 24;
    // Measure the actual hit area once the drawer has stopped translating.
    await checkbox.click({ trial: true });
    const bounds = await checkbox.boundingBox();
    assert(bounds.width >= target && bounds.height >= target, JSON.stringify(bounds));
    const checked = await checkbox.isChecked();
    await checkbox.press("Space");
    assert.equal(await checkbox.isChecked(), !checked);
    assert(await checkbox.evaluate((el) =>
      el.matches(":focus-visible") && getComputedStyle(el).outlineStyle !== "none",
    ));
    await checkbox.press("Space");
    assert.equal(await checkbox.isChecked(), checked);
    assert.deepEqual(errors, []);
    await page.close();
    console.log("OK", width);
  }
} finally {
  await browser.close();
}

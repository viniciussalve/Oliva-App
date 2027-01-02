import { launchChromium } from "./chromium.mjs";
import assert from "node:assert/strict";
const browser = await launchChromium();
try {
  for (const [width, colorScheme] of [
    [1158, "dark"],
    [1158, "light"],
    [390, "dark"],
    [320, "light"],
  ]) {
    const mobile = width < 700;
    const p = await browser.newPage({
      viewport: { width, height: 930 },
      offline: true,
      colorScheme,
      isMobile: mobile,
      hasTouch: mobile,
    });
    p.setDefaultTimeout(3500);
    await p.goto(new URL("../dist/index.html", import.meta.url).href);
    const btn = (name) => p.getByRole("button", { name, exact: true });
    await btn("Design").waitFor();
    if (!mobile) await btn("Expandir Pesquisa").click();
    await p.waitForTimeout(300);
    const guides = async () =>
      p.evaluate(() =>
        Array.from(
          document.querySelectorAll(".branch:not(.flat)"),
          (branch) => {
            const arrow = branch.previousElementSibling
              .querySelector(".expand")
              .getBoundingClientRect();
            const last = branch.lastElementChild.firstElementChild;
            const end = getComputedStyle(last, "::before");
            const r = last.getBoundingClientRect();
            return {
              offset:
                r.left + parseFloat(end.left) - arrow.left - arrow.width / 2,
              mid: r.height / 2 - parseFloat(end.bottom),
              width: end.borderLeftWidth,
              bend: end.borderBottomLeftRadius,
            };
          },
        ),
      );
    const result = await guides();
    console.log(width, colorScheme, JSON.stringify(result.slice(0, 2)));
    assert(result.length >= 2);
    for (const g of result) {
      assert(Math.abs(g.offset) <= 1);
      assert(Math.abs(g.mid) <= 1);
      assert.equal(g.width, "1px");
      assert.notEqual(g.bend, "0px");
    }
    await p
      .locator(".card")
      .first()
      .screenshot({ path: "dist/test-artifacts/tree-" + width + "-" + colorScheme + ".png" });
    if (!mobile) {
      await btn("Marina Lopes").click();
      await p.mouse.move(5, 5);
      await p.waitForTimeout(300);
      await p
        .locator(".card")
        .first()
        .screenshot({ path: "dist/test-artifacts/tree-selected-" + colorScheme + ".png" });
      await btn("Recolher Design").click();
      await btn("Expandir Design").waitFor();
      await btn("Expandir Design").click();
      await btn("Marina Lopes").waitFor();
    }
    // Fixture with an expanded group as the final direct child.
    const nested = await p
      .locator(".branch")
      .first()
      .evaluate((branch) => {
        const group = Array.from(branch.children).find((li) =>
          li.querySelector(".branch"),
        );
        branch.append(group);
        const row = group.firstElementChild;
        return [
          group.offsetHeight > row.offsetHeight,
          getComputedStyle(row, "::before").borderBottomWidth,
          getComputedStyle(group, "::before").content,
        ];
      });
    assert.deepEqual(nested, [true, "1px", "none"]);
    if (width === 320)
      await p
        .locator(".card")
        .first()
        .screenshot({ path: "dist/test-artifacts/tree-nested.png" });
    await p.close();
  }
} finally {
  await browser.close();
}

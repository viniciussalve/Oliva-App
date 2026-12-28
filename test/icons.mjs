import assert from "node:assert/strict";
import fs from "node:fs";

// Verificar as fontes realmente incluídas no arquivo distribuído.
export function checkIconImports(inputs) {
  const sourcePaths = Object.keys(inputs).filter((path) =>
    path.startsWith("src/"),
  );
  const hero = "@heroicons/react/24/outline";
  for (const file of sourcePaths) {
    assert(
      !file.endsWith(".svg"),
      "Use Heroicons em vez de um SVG local em " + file,
    );
    if (!/\.jsx?$/.test(file)) continue;
    const source = fs.readFileSync(file, "utf8");
    const ui =
      file === "src/ui.jsx"
        ? source.replace(/export function Mark\(\) \{[\s\S]*?\n\}/, "")
        : source;
    assert(
      !/<svg\b|data:image\/svg\+xml/.test(ui),
      "Ícone desenhado fora de Heroicons em " + file,
    );
    for (const [, names, from] of ui.matchAll(
      /import\s+([^;]+?)\s+from\s+["']([^"']+)["']/g,
    )) {
      if (from.startsWith(".")) continue;
      if (
        /\w+Icon\b/.test(names) ||
        /heroicons|lucide|react-icons|tabler\/icons|phosphor-icons|fontawesome/.test(
          from,
        )
      ) {
        assert.equal(from, hero, "Confira a biblioteca de ícones em " + file);
      }
    }
  }
  assert(
    Object.keys(inputs).some((path) => path.includes(hero + "/")),
    "Heroicons ausente",
  );
  console.log("OK origem dos ícones da interface · Heroicons");
}

export async function checkVisibleIcons(page) {
  const result = await page.evaluate(() => {
    const icons = [
      ...document.querySelectorAll(
        ".app svg:not(.brand-mark svg, .branch-map > svg.pele-flowchart)",
      ),
    ];
    return {
      count: icons.length,
      wrong: [
        ...new Set(
          icons.flatMap((i) => {
            const c = getComputedStyle(i),
              w = parseFloat(c.width);
            if (!w) return [];
            return parseFloat(c.strokeWidth) ===
              (w <= 16 ? 2 : w <= 18 ? 1.8 : w <= 20 ? 1.7 : 1.6)
              ? []
              : [i.parentElement.className + " " + w + " " + c.strokeWidth];
          }),
        ),
      ],
      invalid: icons.filter(
        (i) => i.dataset.slot !== "icon" || !i.querySelector("path"),
      ).length,
      otherImages: document.querySelectorAll(".app img:not(.rich img)").length,
    };
  });
  assert(
    !result.wrong.length &&
      result.count > 0 &&
      result.invalid === 0 &&
      result.otherImages === 0,
    "Revisar ícones renderizados " + JSON.stringify(result),
  );
}

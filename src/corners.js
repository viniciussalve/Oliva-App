import { FIGMA_SMOOTHING, generateClipPath } from "@lisse/core/path";

// Um único observador para os componentes montados. Medimos em pixels CSS,
// antes das animações, e reusamos a geometria de botões iguais no mesmo lote.
function resize(entries) {
  const paths = new Map();
  function curve(width, height, radius, topOnly) {
    const key = [width, height, radius, topOnly].join("/");
    if (!paths.has(key)) {
      // A mesma curva nos dois eixos. Com 36 px de altura e raio de 12 px,
      // cada canto dispõe de 18 px e comporta até 50% de suavização.
      const available = Math.min(width / 2, topOnly ? height : height / 2);
      const corner = {
        radius,
        smoothing: Math.min(
          FIGMA_SMOOTHING,
          Math.max(0, available / radius - 1),
        ),
        preserveSmoothing: false,
      };
      const config = topOnly
        ? { topLeft: corner, topRight: corner, bottomLeft: 0, bottomRight: 0 }
        : corner;
      paths.set(key, generateClipPath(width, height, config));
    }
    return paths.get(key);
  }

  const updates = [];
  for (const entry of entries) {
    const el = entry.target;
    const size = entry.borderBoxSize?.[0];
    const width = size?.inlineSize ?? el.offsetWidth;
    const height = size?.blockSize ?? el.offsetHeight;
    if (width <= 2 || height <= 2 || !el.isConnected) continue;
    const css = getComputedStyle(el);
    const radius = parseFloat(css.borderTopLeftRadius);
    if (!radius) continue;
    const topOnly = css.borderBottomLeftRadius === "0px";
    // A coluna tem traço externo. Menus, janelas e busca têm traço interno.
    const outside = el.matches(".card") && !topOnly;
    const inside =
      el.matches(".search,.ol-action.secondary") ||
      (el.matches(".sheet,.action-menu") && !topOnly);
    const layered =
      outside ||
      inside ||
      el.matches(
        ".card,.sheet,.ol-toolbar,.ol-toolbar .ol-action,.ol-action.primary,.tabs button,.toast,.save-alert",
      );
    const shape = (inset) =>
      curve(width - 2 * inset, height - 2 * inset, radius - inset, topOnly);
    const fill = shape(inside ? 1 : 0);
    const stroke = outside ? shape(-1) : inside ? shape(0) : null;
    updates.push({ el, layered, stroke, fill });
  }
  for (const { el, layered, stroke, fill } of updates) {
    if (layered) {
      el.style.setProperty("--ol-curve", fill);
      if (stroke) el.style.setProperty("--ol-rim", stroke);
      else el.style.removeProperty("--ol-rim");
      el.dataset.lisse = stroke ? "border" : "surface";
    } else {
      el.style.clipPath = fill;
      el.dataset.lisse = "clip";
    }
  }
}

let observer;
export function smoothCorners(node) {
  if (
    !node ||
    !window.ResizeObserver ||
    !CSS.supports("clip-path", 'path("M0 0H1V1Z")') ||
    node.closest(".entry")
  )
    return;
  observer ??= new ResizeObserver(resize);
  observer.observe(node, { box: "border-box" });
  return () => observer.unobserve(node);
}

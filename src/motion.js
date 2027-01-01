import { useRef, useLayoutEffect, useState } from "react";

const motion = matchMedia("(prefers-reduced-motion: no-preference)");
const timing = { duration: 280, easing: "cubic-bezier(0.22, 1, 0.36, 1)" };

function visibleRows(added) {
  const rows = new Map();
  for (const list of document.querySelectorAll(
    ".scroll-tree, .details-scroll",
  )) {
    const clip = list.getBoundingClientRect();
    if (clip.width === 0 || clip.right < 0 || clip.left >= innerWidth) continue;
    for (const el of list.querySelectorAll("[data-node]")) {
      const rect = el.getBoundingClientRect();
      if (
        (rect.bottom >= clip.top && rect.top <= clip.bottom) ||
        added?.has(el.dataset.node)
      )
        rows.set(el, rect);
    }
  }
  return rows;
}

// O elemento removido deixa de existir para a navegação e o histórico no
// mesmo instante. Apenas sua imagem, inerte, fica por mais alguns quadros.
function fadeRemoved(el, rect) {
  const ghost = el.cloneNode(true);
  ghost.inert = true;
  ghost.setAttribute("aria-hidden", "true");
  ghost.removeAttribute("data-node");
  ghost.removeAttribute("data-menu-open");
  const scope = el.closest(".scroll-tree, .details-scroll");
  const clip = scope.getBoundingClientRect();
  const surface = el.closest(".workspace, .detail");
  const origin = surface.getBoundingClientRect();
  const style = getComputedStyle(el);
  Object.assign(ghost.style, {
    position: "absolute",
    pointerEvents: "none",
    zIndex: 2,
    top: rect.top - origin.top + "px",
    left: rect.left - origin.left + "px",
    width: rect.width + "px",
    height: rect.height + "px",
    paddingLeft: style.paddingLeft,
    paddingRight: style.paddingRight,
    clipPath:
      "inset(" +
      Math.max(0, clip.top - rect.top) +
      "px 0 " +
      Math.max(0, rect.bottom - clip.bottom) +
      "px 0)",
  });
  surface.append(ghost);
  const exit = ghost.animate(
    [{ opacity: 0.85 }, { opacity: 0, transform: "translateX(-8px)" }],
    { duration: 220, easing: "cubic-bezier(0.22, 1, 0.36, 1)" },
  );
  exit.onfinish = exit.oncancel = () => ghost.remove();
}

export function useItemMotion(book, closed) {
  const pending = useRef(null);
  useLayoutEffect(() => {
    const change = pending.current;
    pending.current = null;
    if (!change || !motion.matches) return;
    const { before, added } = change;
    for (const el of before.keys())
      for (const a of el.getAnimations()) if (a.id === "shift") a.cancel();
    for (const [el, rect] of visibleRows(added)) {
      const old = before.get(el);
      if (old) {
        const y = old.top - rect.top;

        if (Math.abs(y) > 1 && Math.abs(y) < innerHeight)
          el.animate(
            [{ transform: "translateY(" + y + "px)" }, { transform: "none" }],
            { ...timing, id: "shift" },
          );
      } else if (added.has(el.dataset.node)) {
        el.animate(
          [
            {
              opacity: 0,
              transform: "translateY(-6px)",
              backgroundColor: "light-dark(#e5ebcf,#465236)",
            },
            {
              opacity: 0,
              transform: "translateY(-6px)",
              backgroundColor: "light-dark(#e5ebcf,#465236)",
              offset: 0.14,
            },
            {
              opacity: 1,
              transform: "none",
              backgroundColor: "light-dark(#eef1e1,#343d2a)",
              offset: 0.48,
            },
            { opacity: 1, transform: "none", backgroundColor: "transparent" },
          ],
          { duration: 440, easing: "ease-out" },
        );
      }
    }
  }, [book, closed]);

  return function prepare(items, removed = null) {
    if (!motion.matches) return;
    const before = visibleRows();
    const added = new Set();
    function visit(n) {
      added.add(n.id);
      n.items.forEach(visit);
    }
    items.forEach(visit);
    if (removed) {
      for (const [el, rect] of before)
        if (
          Array.isArray(removed)
            ? removed.includes(el.dataset.node)
            : el.dataset.node === removed
        )
          fadeRemoved(el, rect);
    }
    pending.current = { before, added };
  };
}

// Only direct disclosures animate. Search, drag and restored state stay instant.
const disclosures = new WeakSet();
export function disclosureState(next) {
  disclosures.add(next);
  return next;
}

export function useBranchMotion(open, closed) {
  const ref = useRef(null);
  const previous = useRef(open);
  const current = useRef(null);
  const [retained, retain] = useState(open);
  useLayoutEffect(() => {
    if (previous.current === open) return;
    const el = ref.current;
    // When collapsing a whole column, keep nested lists inside the parent reveal.
    if (!open && el?.parentElement.closest(".branch[inert]")) return;
    previous.current = open;
    const active = current.current;
    const start = active && el ? el.getBoundingClientRect().height : null;
    active?.cancel();
    current.current = null;
    if (
      !el ||
      !disclosures.has(closed) ||
      !motion.matches
    ) {
      retain(open);
      return;
    }
    // Reveal the actual list and its guides together without scaling the text.
    const full = el.getBoundingClientRect().height;
    const from = start ?? (open ? 0 : full);
    const to = open ? full : 0;
    if (Math.abs(from - to) < 1) {
      retain(open);
      return;
    }
    if (open) retain(true);
    const frame = (height) => ({
      height: height + "px",
      opacity: 0.55 + (0.45 * height) / full,
      marginTop: "calc(var(--space-row) * " + (height / full - 1) + ")",
      overflow: "clip",
      overflowClipMargin: "5px",
      clipPath: "inset(-5px 0 0)",
    });
    const animation = el.animate([frame(from), frame(to)], {
      id: "branch-reveal",
      duration: (open ? 260 : 220) * Math.min(1, Math.abs(to - from) / full),
      easing: "cubic-bezier(0.22, 1, 0.36, 1)",
      fill: "both",
    });
    current.current = animation;
    animation.onfinish = () => {
      if (current.current !== animation) return;
      current.current = null;
      if (open) animation.cancel();
      else retain(false);
    };
  }, [open, closed]);
  useLayoutEffect(() => () => current.current?.cancel(), []);
  return { ref, visible: open || retained };
}

import { useRef, useLayoutEffect, useState } from "react";
import { prefersMotion, sampleSpring } from "./spring";

const activeShifts = new WeakMap();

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
    [
      { opacity: 0.9, transform: "translate3d(0,0,0) scale(1)" },
      { opacity: 0, transform: "translate3d(-10px,0,0) scale(0.985)" },
    ],
    { duration: 210, easing: "cubic-bezier(0.22, 1, 0.36, 1)" },
  );
  exit.onfinish = exit.oncancel = () => ghost.remove();
}

export function useItemMotion(book, closed) {
  const pending = useRef(null);
  useLayoutEffect(() => {
    const change = pending.current;
    pending.current = null;
    if (!change || !prefersMotion()) return;
    const { before, added } = change;
    const carriedVelocity = new WeakMap();
    for (const el of before.keys()) {
      const running = activeShifts.get(el);
      if (running) {
        const [, v] = running.at(running.anim.currentTime);
        carriedVelocity.set(el, v);
        running.anim.cancel();
        activeShifts.delete(el);
      }
      for (const a of el.getAnimations()) if (a.id === "shift") a.cancel();
    }
    for (const [el, rect] of visibleRows(added)) {
      const old = before.get(el);
      if (old) {
        const y = old.top - rect.top;
        const dist = Math.abs(y);
        if (dist > 1 && dist < innerHeight) {
          const response = 0.28 + 0.12 * Math.min(1, Math.sqrt(dist / 360));
          const spring = sampleSpring(
            y,
            carriedVelocity.get(el) || 0,
            0,
            { response, damping: 1 },
            {
              steps: 32,
              precision: 0.35,
              velocityPrecision: 4,
              minMs: 220,
              maxMs: 480,
            },
          );
          const anim = el.animate(
            spring.values.map((pos) => ({
              transform:
                pos === 0
                  ? "none"
                  : "translate3d(0," + pos.toFixed(2) + "px,0)",
            })),
            { duration: spring.duration, id: "shift" },
          );
          activeShifts.set(el, { anim, at: spring.at });
          anim.onfinish = anim.oncancel = () => {
            if (activeShifts.get(el)?.anim === anim) activeShifts.delete(el);
          };
        }
      } else if (added.has(el.dataset.node)) {
        const spring = sampleSpring(
          -8,
          0,
          0,
          { response: 0.34, damping: 1 },
          {
            steps: 24,
            precision: 0.1,
            velocityPrecision: 2,
            minMs: 280,
            maxMs: 420,
          },
        );
        const frames = spring.values.map((pos, i) => {
          const p = i / (spring.values.length - 1);
          const opacity =
            i === 0 ? 0 : i === spring.values.length - 1 ? 1 : Math.min(1, p * 2.2);
          const bg =
            p < 0.2
              ? "light-dark(#e5ebcf,#465236)"
              : p < 0.55
                ? "light-dark(#eef1e1,#343d2a)"
                : "transparent";
          return {
            opacity,
            transform:
              pos === 0 ? "none" : "translate3d(0," + pos.toFixed(2) + "px,0)",
            backgroundColor: bg,
          };
        });
        el.animate(frames, { duration: spring.duration });
      }
    }
  }, [book, closed]);

  return function prepare(items, removed = null) {
    if (!prefersMotion()) return;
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
    const [start, startVelocity] =
      active && el ? active.at(active.anim.currentTime) : [null, 0];
    active?.anim.cancel();
    current.current = null;
    if (!el || !disclosures.has(closed) || !prefersMotion()) {
      retain(open);
      return;
    }
    // Reveal the actual list and its guides together without scaling the text.
    const full = el.getBoundingClientRect().height;
    const from = start ?? (open ? 0 : full);
    const to = open ? full : 0;
    const dist = Math.abs(to - from);
    if (dist < 1 || full < 1) {
      retain(open);
      return;
    }
    if (open) retain(true);
    // Scale spring response smoothly with height so short and tall branches share organic pacing.
    const response =
      (open ? 0.28 : 0.25) + 0.1 * Math.min(1, Math.sqrt(dist / 320));
    const spring = sampleSpring(
      from,
      startVelocity,
      to,
      { response, damping: 1 },
      {
        steps: 32,
        precision: 0.4,
        velocityPrecision: 5,
        minMs: open ? 230 : 200,
        maxMs: open ? 460 : 400,
      },
    );
    const frame = (rawHeight) => {
      const height = Math.max(0, Math.min(full, rawHeight));
      const ratio = height / full;
      return {
        height: height.toFixed(2) + "px",
        opacity: +(0.45 + 0.55 * ratio).toFixed(3),
        marginTop: "calc(var(--space-row) * " + (ratio - 1).toFixed(4) + ")",
        overflow: "clip",
        overflowClipMargin: "5px",
        clipPath: "inset(-5px 0 0)",
      };
    };
    const anim = el.animate(spring.values.map(frame), {
      id: "branch-reveal",
      duration: spring.duration,
      fill: "both",
    });
    const entry = { anim, at: spring.at };
    current.current = entry;
    anim.onfinish = () => {
      if (current.current !== entry) return;
      current.current = null;
      if (open) anim.cancel();
      else retain(false);
    };
  }, [open, closed]);
  useLayoutEffect(() => () => current.current?.anim.cancel(), []);
  return { ref, visible: open || retained };
}

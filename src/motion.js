import { useRef, useLayoutEffect, useState } from "react";
import { SPRINGS, prefersMotion, sampleSpring, scaleResponse } from "./spring";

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
  const spring = sampleSpring(0, 0, 1, SPRINGS.tactile, {
    steps: 20,
    precision: 0.005,
    velocityPrecision: 0.04,
    minMs: 130,
    maxMs: 185,
  });
  const exit = ghost.animate(
    spring.values.map((p, i) => ({
      opacity: i === spring.values.length - 1 ? 0 : +(0.9 * (1 - p)).toFixed(3),
      transform:
        "translate3d(" +
        (-7 * p).toFixed(2) +
        "px,0,0) scale(" +
        (1 - 0.015 * p).toFixed(4) +
        ")",
    })),
    { duration: spring.duration },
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
          const response = scaleResponse(0.21, dist, 360, 0.07);
          const spring = sampleSpring(
            y,
            carriedVelocity.get(el) || 0,
            0,
            { response, damping: 1 },
            {
              steps: 28,
              precision: 0.4,
              velocityPrecision: 5,
              minMs: 170,
              maxMs: 300,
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
        const spring = sampleSpring(-6, 0, 0, SPRINGS.spatial, {
          steps: 24,
          precision: 0.15,
          velocityPrecision: 2.5,
          minMs: 210,
          maxMs: 300,
        });
        const frames = spring.values.map((pos, i) => {
          const p = i / (spring.values.length - 1);
          const opacity =
            i === 0 ? 0 : i === spring.values.length - 1 ? 1 : Math.min(1, p * 2.4);
          const bg =
            p < 0.22
              ? "light-dark(#e5ebcf,#465236)"
              : p < 0.58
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
    active?.cancel();
    current.current = null;
    if (!el || !disclosures.has(closed) || !prefersMotion()) {
      retain(open);
      return;
    }
    // Reveal the actual list, its guides, and its hinge chevron on one spring clock.
    const full = el.getBoundingClientRect().height;
    const from = start ?? (open ? 0 : full);
    const to = open ? full : 0;
    const dist = Math.abs(to - from);
    if (dist < 1 || full < 1) {
      retain(open);
      return;
    }
    if (open) retain(true);
    const response = scaleResponse(open ? 0.21 : 0.19, dist, 340, 0.06);
    const spring = sampleSpring(
      from,
      startVelocity,
      to,
      { response, damping: 1 },
      {
        steps: 28,
        precision: 0.45,
        velocityPrecision: 6,
        minMs: open ? 175 : 155,
        maxMs: open ? 300 : 260,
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
    // Couple the parent chevron rotation and immediate children slide to the exact same spring.
    const chevron = el.previousElementSibling?.querySelector(".expand svg");
    const chevronAnim = chevron?.animate(
      spring.values.map((rawHeight) => {
        const ratio = Math.max(0, Math.min(1, rawHeight / full));
        return { transform: "rotate(" + (90 * ratio).toFixed(2) + "deg)" };
      }),
      { id: "branch-chevron", duration: spring.duration, fill: "both" },
    );
    const childAnims = [];
    for (const child of el.children) {
      if (child.nodeType !== 1) continue;
      childAnims.push(
        child.animate(
          spring.values.map((rawHeight, i) => {
            const ratio = Math.max(0, Math.min(1, rawHeight / full));
            return {
              transform:
                i === spring.values.length - 1 && open
                  ? "none"
                  : "translate3d(0," + (-5 * (1 - ratio)).toFixed(2) + "px,0)",
            };
          }),
          { id: "branch-child", duration: spring.duration },
        ),
      );
    }
    const cancel = () => {
      anim.cancel();
      chevronAnim?.cancel();
      for (const a of childAnims) a.cancel();
    };
    const entry = { anim, at: spring.at, cancel };
    current.current = entry;
    anim.onfinish = () => {
      if (current.current !== entry) return;
      current.current = null;
      chevronAnim?.cancel();
      for (const a of childAnims) a.cancel();
      if (open) anim.cancel();
      else retain(false);
    };
  }, [open, closed]);
  useLayoutEffect(() => () => current.current?.cancel(), []);
  return { ref, visible: open || retained };
}

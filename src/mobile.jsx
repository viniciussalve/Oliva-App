import React, { useLayoutEffect, useRef, useSyncExternalStore } from "react";
import { mobile } from "./storage";
import { smoothCorners } from "./corners";
import { motionTiming, prefersMotion, rubberband } from "./spring";

const layout = matchMedia(mobile);
function watchLayout(change) {
  layout.addEventListener("change", change);
  return () => layout.removeEventListener("change", change);
}

export function useMobileLayout() {
  return useSyncExternalStore(watchLayout, () => layout.matches);
}

function labelBounds(tab) {
  const inset = parseFloat(getComputedStyle(tab).paddingInlineStart);
  return { left: tab.offsetLeft + inset, width: Math.max(1, tab.offsetWidth - 2 * inset) };
}

// Work in the strip's coordinates, including the in-flight underline when a
// second gesture or a keyboard shortcut interrupts the previous change.
export function MobileColumns({ columns, active, select, canvas, marker }) {
  const strip = useRef(null);
  const previous = useRef(null);
  useLayoutEffect(() => {
    const nav = strip.current;
    const current = nav.querySelector("[aria-current]");
    if (!current) return;
    const line = marker.current;
    const last = previous.current;
    const index = columns.indexOf(active);
    const changed = last && last.id !== active.id;
    const start = changed && prefersMotion() ? line.getBoundingClientRect() : null;
    if (changed) {
      line.getAnimations().forEach(a => a.cancel());
      line.style.transform = "";
    }
    function align() {
      const { left, width } = labelBounds(current);
      const viewport = nav.clientWidth;
      const before = previous.current;
      previous.current = { id: active.id, index, left, width, viewport };
      // Reveal a moved or resized tab, but preserve manual scrolling when
      // the user edits an unrelated item in the current column.
      if (before?.id === active.id && before.left === left &&
          before.width === width && before.viewport === viewport) return;
      line.style.left = left + "px";
      line.style.width = width + "px";
      current.scrollIntoView({ inline: "nearest", block: "nearest" });
    }
    align();
    if (start?.width) {
      const end = line.getBoundingClientRect();
      const timing = motionTiming(nav, "base");
      line.animate([
        { transform: `translateX(${start.left - end.left}px) scaleX(${start.width / end.width})` },
        { transform: "none" },
      ], { ...timing, id: "column-indicator" });
      canvas.current.querySelector(".scroll-tree")?.animate([
        { translate: (index < last.index ? -24 : 24) + "px 0", opacity: 0.55 },
        { translate: "0 0", opacity: 1 },
      ], { ...timing, id: "column-page" });
    }
    const resize = new ResizeObserver(align);
    resize.observe(nav);
    for (const tab of nav.querySelectorAll("button")) resize.observe(tab);
    return () => resize.disconnect();
  }, [active, columns, canvas, marker]);

  function keyDown(e, index) {
    if (e.altKey || e.metaKey || e.ctrlKey || e.shiftKey) return;
    const next = { ArrowLeft: index - 1, ArrowRight: index + 1, Home: 0, End: columns.length - 1 }[e.key];
    if (!columns[next]) return;
    e.preventDefault();
    strip.current.querySelectorAll("button")[next].focus({ preventScroll: true });
    select(columns[next].id);
  }

  return (
    <nav className="tabstrip" aria-label="Colunas" ref={strip}>
      {columns.map((col, i) => (
        <button
          type="button" ref={smoothCorners} key={col.id}
          data-tab-col={col.id} title={col.title}
          className={active === col ? "current" : ""}
          aria-current={active === col ? "true" : undefined}
          onClick={() => select(col.id)}
          onKeyDown={e => keyDown(e, i)}
        >
          {col.title}
        </button>
      ))}
      <span ref={marker} aria-hidden="true" className="column-indicator" />
    </nav>
  );
}

// Only horizontal touch gestures on the list page through columns. Keep
// the edges for system navigation, and icons and headers for drag-and-drop.
export function useColumnSwipe(columns, active, select, enabled) {
  const marker = useRef(null);
  const gesture = useRef(null);
  const suppress = useRef(false);
  useLayoutEffect(() => () => {
    const g = gesture.current;
    if (g) {
      g.list.style.translate = "";
      g.line.style.transform = "";
      gesture.current = null;
    }
  }, [enabled, active.id]);

  function release(e) {
    const g = gesture.current;
    if (!g || g.id !== e.pointerId) return;
    gesture.current = null;
    if (!g.swiping) return;
    suppress.current = true;
    const dx = e.clientX - g.x;
    const next = columns[columns.indexOf(active) + (dx < 0 ? 1 : -1)];
    g.list.style.translate = "";
    if (enabled && e.type === "pointerup" && next && Math.abs(dx) >= g.threshold) {
      // The incoming column measures the current underline before resetting it.
      select(next.id);
      return;
    }
    const transform = g.line.style.transform;
    g.line.style.transform = "";
    if (prefersMotion() && g.offset) {
      const timing = { ...motionTiming(g.list, "fast"), id: "column-return" };
      g.list.animate([{ translate: g.offset + "px 0" }, { translate: "0 0" }], timing);
      if (transform) g.line.animate([{ transform }, { transform: "none" }], timing);
    }
  }

  const gestureProps = {
    onPointerDownCapture(e) {
      suppress.current = false;
      if (!enabled || !e.isPrimary || e.pointerType !== "touch" || columns.length < 2 ||
          e.clientX < 24 || e.clientX > innerWidth - 24 ||
          e.target.closest(".row-type, .expand, .ol-action, .guide-hit")) return;
      const list = e.target.closest(".scroll-tree");
      if (list) gesture.current = {
        id: e.pointerId, x: e.clientX, y: e.clientY,
        list, line: marker.current, threshold: Math.min(64, list.clientWidth * 0.16),
      };
    },
    onPointerMoveCapture(e) {
      const g = gesture.current;
      if (!g || g.id !== e.pointerId) return;
      const dx = e.clientX - g.x;
      if (!g.swiping) {
        const dy = e.clientY - g.y;
        if (Math.hypot(dx, dy) < 10) return;
        if (!enabled || Math.abs(dx) < Math.abs(dy) * 1.5) {
          gesture.current = null;
          return;
        }
        g.swiping = true;
        if (prefersMotion()) {
          for (const animation of g.list.getAnimations()) {
            if (animation.id === "column-page" || animation.id === "column-return")
              animation.cancel();
          }
          g.line.getAnimations().forEach(a => a.cancel());
          const tabs = g.line.parentElement.querySelectorAll("button");
          const i = columns.indexOf(active);
          g.from = labelBounds(tabs[i]);
          g.before = tabs[i - 1] && labelBounds(tabs[i - 1]);
          g.after = tabs[i + 1] && labelBounds(tabs[i + 1]);
        }
      }
      if (!g.from || !prefersMotion()) return;
      const to = (dx < 0 ? g.after : g.before) || g.from;
      const progress = Math.min(0.8, Math.abs(dx) / (g.threshold * 2));
      const shift = (to.left - g.from.left) * progress;
      const scale = 1 + (to.width / g.from.width - 1) * progress;
      g.line.style.transform = `translateX(${shift}px) scaleX(${scale})`;
      g.offset = rubberband(dx, 80);
      g.list.style.translate = g.offset + "px 0";
    },
    onPointerUpCapture: release,
    onPointerCancelCapture: release,
    onLostPointerCapture: release,
    onClickCapture(e) {
      if (suppress.current && e.detail) {
        e.preventDefault();
        e.stopPropagation();
      }
      suppress.current = false;
    },
  };
  return { marker, gestureProps };
}

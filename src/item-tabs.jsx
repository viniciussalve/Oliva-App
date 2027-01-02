import React, { useRef, useLayoutEffect } from "react";
import { PlusIcon, XMarkIcon } from "@heroicons/react/24/outline";

export function ItemTabs({
  ids,
  index,
  selected,
  reorder,
  activate,
  close,
  search,
}) {
  const strip = useRef(null);
  useLayoutEffect(() => {
    const el = strip.current;
    const tab = el.querySelector("[aria-selected=true]")?.parentElement;
    if (!tab) return;
    function reveal() {
      if (el.classList.contains("sorting")) return;
      const left = tab.offsetLeft, right = left + tab.offsetWidth;
      if (left < el.scrollLeft) el.scrollLeft = left;
      else if (right > el.scrollLeft + el.clientWidth)
        el.scrollLeft = right - el.clientWidth;
    }
    reveal();
    const observer = new ResizeObserver(reveal);
    observer.observe(el);
    observer.observe(tab);
    return () => observer.disconnect();
  }, [selected, ids.length]);
  useLayoutEffect(() => {
    const el = strip.current;
    function scroll(e) {
      if (
        e.deltaX ||
        e.ctrlKey ||
        e.shiftKey ||
        el.scrollWidth <= el.clientWidth
      )
        return;
      e.preventDefault();
      el.scrollLeft += e.deltaY;
    }
    el.addEventListener("wheel", scroll, { passive: false });
    let idle;
    function show() {
      el.toggleAttribute("data-scroll-x", true);
      clearTimeout(idle);
      idle = setTimeout(() => el.removeAttribute("data-scroll-x"), 650);
    }
    function edge(e) {
      const bottom = el.getBoundingClientRect().bottom;
      el.toggleAttribute(
        "data-edge-x",
        e.clientY >= bottom - 9 && e.clientY <= bottom,
      );
    }
    const leave = () => el.removeAttribute("data-edge-x");
    el.addEventListener("scroll", show);
    el.addEventListener("mousemove", edge);
    el.addEventListener("mouseleave", leave);
    return () => {
      clearTimeout(idle);
      el.removeEventListener("scroll", show);
      el.removeEventListener("mousemove", edge);
      el.removeEventListener("mouseleave", leave);
      el.removeEventListener("wheel", scroll);
    };
  }, []);
  const drag = useRef(null);
  const suppressClick = useRef(false);
  useLayoutEffect(() => () => drag.current?.stop(false), []);
  function start(e, from) {
    if (e.button !== 0 || !e.isPrimary || drag.current) return;
    suppressClick.current = false;
    if (ids.length < 2) return;
    const button = e.currentTarget,
      el = strip.current;
    const nodes = el.querySelectorAll(".item-tab");
    const closeButtons = el.querySelectorAll(".tab-close");
    const current = nodes[from];
    const origin = e.clientX,
      scroll = el.scrollLeft;
    const gap = parseFloat(getComputedStyle(el).columnGap);
    const step = current.offsetWidth + gap;
    const center = (node) => node.offsetLeft + node.offsetWidth / 2;
    const bounds = el.getBoundingClientRect();
    const max = el.scrollWidth - current.offsetWidth - current.offsetLeft;
    button.setPointerCapture(e.pointerId);
    let x = origin,
      to = from,
      frame,
      moving = false;
    function paint() {
      const dx = Math.max(
        -current.offsetLeft,
        Math.min(max, x - origin + el.scrollLeft - scroll),
      );
      const pos = current.offsetLeft + dx + (dx > 0 ? current.offsetWidth : 0);
      to = from;
      while (to > 0 && pos < center(nodes[to - 1])) to--;
      while (to < nodes.length - 1 && pos > center(nodes[to + 1])) to++;
      nodes.forEach((node, i) => {
        const shift =
          i === from
            ? dx
            : i >= to && i < from
              ? step
              : i <= to && i > from
                ? -step
                : 0;
        const translate = "translateX(" + shift + "px)";
        node.style.transform = translate;
        closeButtons[i].style.transform = translate;
      });
    }
    function tick() {
      const v = x < bounds.left + 24 ? -7 : x > bounds.right - 24 ? 7 : 0;
      if (v && el.scrollWidth > el.clientWidth) {
        el.scrollLeft += v;
        paint();
      }
      frame = requestAnimationFrame(tick);
    }
    function stop(commit) {
      cancelAnimationFrame(frame);
      window.removeEventListener("blur", cancel);
      window.removeEventListener("keydown", escape, true);
      drag.current = null;
      if (!moving) return;
      el.classList.remove("sorting");
      current.classList.remove("lifted");
      closeButtons[from].classList.remove("lifted");
      for (const node of [...nodes, ...closeButtons])
        node.style.removeProperty("transform");
      if (commit && from !== to) {
        const next = ids.slice();
        next.splice(to, 0, ...next.splice(from, 1));
        reorder(next);
      }
    }
    const cancel = () => stop(false);
    const escape = (event) => {
      if (event.key !== "Escape") return;
      event.stopPropagation();
      cancel();
    };
    window.addEventListener("blur", cancel);
    window.addEventListener("keydown", escape, true);
    drag.current = {
      stop,
      pointer: e.pointerId,
      move(event) {
        x = event.clientX;
        if (!moving) {
          if (Math.abs(x - origin) < 5) return;
          moving = suppressClick.current = true;

          el.classList.add("sorting");
          current.classList.add("lifted");
          closeButtons[from].classList.add("lifted");
          frame = requestAnimationFrame(tick);
        }
        paint();
      },
    };
  }
  function keyboard(e, i) {
    const next = {
      ArrowLeft: (i + ids.length - 1) % ids.length,
      ArrowRight: (i + 1) % ids.length,
      Home: 0,
      End: ids.length - 1,
    }[e.key];
    if (next === undefined && e.key !== "Delete") return;
    e.preventDefault();
    e.stopPropagation();
    if (e.key === "Delete") close(ids[i]);
    else activate(ids[next]);
    requestAnimationFrame(() =>
      strip.current
        ?.querySelector("[aria-selected=true]")
        ?.focus({ preventScroll: true }),
    );
  }
  return (
    <div className="item-tabs" role="group" aria-label="Abas">
      <div className="tab-track" ref={strip}>
        <div
          role="tablist"
          aria-label="Itens abertos"
          style={{ gridColumn: "1 / span " + ids.length }}
        >
          {ids.map((id, i) => {
            const entry = index.get(id),
              title = entry.item.title,
              active = id === selected;
            return (
              <div
                key={id}
                className="item-tab"
                role="presentation"
                onMouseDown={(e) => {
                  if (e.button === 1) e.preventDefault();
                }}
                onAuxClick={(e) => {
                  if (e.button !== 1) return;
                  e.preventDefault();
                  close(id);
                }}
              >
                <button
                  role="tab"
                  aria-keyshortcuts="Delete"
                  id={"open-" + id}
                  aria-selected={active}
                  aria-controls={active ? "current-item" : undefined}
                  title={[...entry.path, entry.item]
                    .map((n) => n.title)
                    .join(" / ")}
                  tabIndex={active ? 0 : -1}
                  onPointerDown={(e) => start(e, i)}
                  onPointerMove={(e) => {
                    if (drag.current?.pointer === e.pointerId)
                      drag.current.move(e);
                  }}
                  onPointerUp={(e) => {
                    if (drag.current?.pointer === e.pointerId)
                      drag.current.stop(true);
                  }}
                  onLostPointerCapture={() => drag.current?.stop(false)}
                  onPointerCancel={() => drag.current?.stop(false)}
                  onClick={(e) => {
                    if (!e.detail || !suppressClick.current) activate(id);
                  }}
                  onKeyDown={(e) => keyboard(e, i)}
                >
                  {title}
                </button>
              </div>
            );
          })}
        </div>
        {/* Match the same grid cells without putting close buttons in the tab list. */}
        {ids.map((id, i) => (
          <button
            className="tab-close"
            key={id}
            style={{ gridColumn: i + 1 }}
            data-current={id === selected || undefined}
            aria-label={"Fechar aba " + index.get(id).item.title}
            title="Fechar aba"
            tabIndex={-1}
            onClick={() => close(id)}
          >
            <XMarkIcon />
          </button>
        ))}
      </div>
      <button
        aria-label="Abrir em nova aba"
        title="Abrir em nova aba"
        onClick={search}
      >
        <PlusIcon />
      </button>
    </div>
  );
}

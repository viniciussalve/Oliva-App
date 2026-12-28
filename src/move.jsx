import React, { useRef, useEffect } from "react";

export function ColumnRow({ col, api, children }) {
  const drag = useDrag(col, api, true);
  return (
    <div className="inline column-choice" data-list-col={col.id} {...drag}>
      {children}
    </div>
  );
}

// Cabeçalhos, abas e lista de colunas compartilham o mesmo índice.
function destinationAt(x, y, source, column, index, locked) {
  const over = document.elementFromPoint(x, y);
  const tab = over?.closest("[data-tab-col]");
  let card = over?.closest("[data-col]");
  if (column && over?.matches(".desktop .board")) {
    const cards = Array.from(over.querySelectorAll("[data-col]"));
    const slot = cards.filter(
      (c) => x > c.getBoundingClientRect().right,
    ).length;
    card = cards[slot > index.get(source).order ? slot - 1 : slot];
  }
  const listRow = over?.closest("[data-list-col]");
  const container = listRow || tab || card;
  const id =
    container &&
    (container.dataset.listCol ||
      container.dataset.tabCol ||
      container.dataset.col);
  if(id&&(!index.has(id)||locked(id)))return null;
  if (column) {
    if (!container) return null;
    if (source === id) return null;
    const forward = index.get(source).order < index.get(id).order;
    const mark = listRow
      ? forward
        ? "after"
        : "before"
      : forward
        ? "right"
        : "left";
    return { el: container, id, mark };
  }
  if (listRow) return null;
  let row = over?.closest("[data-node]");
  if (!row && over?.closest(".tree, .ol-list")) {
    // O intervalo de 2 px entre as linhas também aceita a soltura.
    row =
      document.elementFromPoint(x, y - 2)?.closest("[data-node]") ||
      document.elementFromPoint(x, y + 2)?.closest("[data-node]");
  }
  if (!row) return container ? { el: container, id, mark: "inside" } : null;
  const itemId = row.dataset.node;
  if (itemId === source || index.get(itemId).path.some((n) => n.id === source))
    return null;
  const rect = row.getBoundingClientRect();
  const fraction = (y - rect.top) / rect.height;
  return {
    el: row,
    id: itemId,
    mark: fraction < 0.25 ? "before" : fraction > 0.75 ? "after" : "inside",
  };
}

function autoScroll(x, y, column, dt) {
  const over = document.elementFromPoint(x, y);
  const area = over?.closest(
    column ? ".sheet-scroll" : ".scroll-tree, .details-scroll",
  );
  const board = over?.closest(".board, .tabstrip");
  const speed = (v, start, end) => {
    const edge = Math.min(v - start, end - v);
    return edge >= 36
      ? 0
      : Math.round(
          (v - start < end - v ? -1 : 1) *
            dt *
            0.66 *
            (1 - Math.max(0, edge) / 36) ** 1.5,
        );
  };
  if (area) {
    const { top, bottom } = area.getBoundingClientRect();
    area.scrollTop += speed(y, top, bottom);
  }
  if (board) {
    const { left, right } = board.getBoundingClientRect();
    board.scrollLeft += speed(x, left, right);
  }
}

export function useDrag(item, api, column = false) {
  const gesture = useRef(null);
  const moved = useRef(false);
  const { id, title } = item;
  useEffect(() => () => gesture.current?.cancel(), []);
  function start(e) {
    if(api.locked(id))return;
    if (e.button !== 0 || !e.isPrimary || gesture.current) return;
    moved.current = false;
    if (
      (column && api.columnCount < 2) ||
      e.target.closest(".expand, .ol-action")
    )
      return;
    const row = e.currentTarget;
    // No toque, deixe o restante da linha livre para rolar a árvore.
    if (
      e.pointerType === "touch" &&
      !row.matches("header") &&
      !e.target.closest(".row-type, .ol-row-content, .choice")
    )
      return;
    // Manter a captura no botão de conteúdo preserva seu clique normal.
    const capture =
      e.target.closest(".node-name, .row-type, .ol-row-content, .choice") || row;
    const surface = row.closest("dialog") || row.closest(".app");
    const origin = row.closest("[data-node],[data-list-col],[data-col]");
    const { pointerId, clientX: x0, clientY: y0 } = e;
    let x = x0,
      y = y0,
      preview = null,
      target = null,
      frame;
    let lastTick = 0,
      offsetX = 0,
      offsetY = 0;
    capture.setPointerCapture(pointerId);

    function update() {
      if (!preview) return;
      const next = destinationAt(x, y, id, column, api.index, api.locked);
      if (
        next &&
        !column &&
        api.batch.marked.has(id) &&
        api.batch
          .targets(id)
          .some(
            (k) =>
              next.id === k ||
              api.index.get(next.id)?.path.some((p) => p.id === k),
          )
      ) {
        target?.el.removeAttribute("data-drop");
        target = null;
        delete preview.dataset.placement;
        preview.style.transform =
          "translate(" + (x - offsetX) + "px," + (y - offsetY) + "px)";
        return;
      }
      if (target?.el !== next?.el || target?.mark !== next?.mark) {
        target?.el.removeAttribute("data-drop");
        if (next) next.el.dataset.drop = next.mark;
        if (next) {
          const action = {inside:"Dentro de",before:"Antes de",after:"Depois de",left:"Antes de",right:"Depois de"};
          preview.dataset.placement = action[next.mark]+" "+api.index.get(next.id).item.title;
        } else delete preview.dataset.placement;
      }
      target = next;
      const px = x - offsetX,
        py = y - offsetY;
      preview.style.transform = "translate(" + px + "px," + py + "px)";
    }
    function tick(now) {
      autoScroll(x, y, column, Math.min(32, now - (lastTick || now)));
      lastTick = now;
      update();
      frame = requestAnimationFrame(tick);
    }
    function move(event) {
      if (event.pointerId !== pointerId) return;
      x = event.clientX;
      y = event.clientY;
      if (
        !preview &&
        Math.hypot(x - x0, y - y0) >= (e.pointerType === "touch" ? 9 : 5)
      ) {
        moved.current = true;
        api.didDrag.current = true;
        surface.classList.add("is-moving");
        origin.dataset.dragging = "true";
        preview = document.createElement("div");
        preview.className = "move-preview";
        preview.setAttribute("aria-hidden", "true");
        const name = document.createElement("span");
        name.className = "ellipsis";
        name.textContent =
          !column && api.batch.marked.has(id) && api.batch.list.length > 1
            ? api.batch.list.length + " itens"
            : title;
        preview.append(name);
        surface.append(preview);
        const rect = row.getBoundingClientRect();
        offsetX = ((x0 - rect.left) / rect.width) * preview.offsetWidth;
        offsetY = ((y0 - rect.top) / rect.height) * preview.offsetHeight;
        frame = requestAnimationFrame(tick);
      }
      update();
    }
    function cancel() {
      gesture.current = null;
      cancelAnimationFrame(frame);
      document.removeEventListener("keydown", escape, true);
      window.removeEventListener("blur", cancel);
      window.removeEventListener("resize", cancel);
      if (capture.hasPointerCapture(pointerId))
        capture.releasePointerCapture(pointerId);
      target?.el.removeAttribute("data-drop");
      origin.removeAttribute("data-dragging");
      surface.classList.remove("is-moving");
      preview?.remove();
    }
    function escape(event) {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        moved.current = true;
        cancel();
      }
    }
    function finish(event) {
      if (event.pointerId !== pointerId) return;
      if (preview) move(event);
      cancel();
      if (!target) return;
      if (column) api.reorderColumn(id, target.id);
      else api.move(id, target.id, target.mark);
    }
    gesture.current = { move, cancel, finish };
    document.addEventListener("keydown", escape, true);
    window.addEventListener("blur", cancel);
    window.addEventListener("resize", cancel);
  }
  return {
    onPointerDown: start,
    onPointerMove: (e) => gesture.current?.move(e),
    onPointerUp: (e) => gesture.current?.finish(e),
    onPointerCancel: () => gesture.current?.cancel(),
    onLostPointerCapture: () => gesture.current?.cancel(),
    onClickCapture(e) {
      if (moved.current && e.detail > 0) {
        e.preventDefault();
        e.stopPropagation();
      }
      moved.current = false;
    },
  };
}

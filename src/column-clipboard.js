import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { uid, walk } from "./model";
import { SPRINGS, prefersMotion, sampleSpring, scaleResponse } from "./spring";

const commands = {
  d: "duplicate",
  c: "copy",
  v: "paste",
  x: "cut",
  r: "replace",
};

function animateSpring(el, frames, duration) {
  if (!prefersMotion() || !el) return;
  el.getAnimations()
    .filter((a) => a.id === "column-action")
    .forEach((a) => a.cancel());
  el.animate(frames, { id: "column-action", duration });
}

function useColumnMotion(canvas, cols) {
  const pending = useRef(null);
  const cards = () => [...canvas.current.querySelectorAll(".card[data-col]")];
  useLayoutEffect(() => {
    const action = pending.current;
    pending.current = null;
    if (!action || !prefersMotion()) return;
    // Share a single spatial spring across the inserted/replaced column and all shifted siblings.
    const allCards = cards();
    let maxShift = 0;
    for (const el of allCards) {
      const left = action.before.get(el.dataset.col);
      if (left !== undefined) maxShift = Math.max(maxShift, Math.abs(left - el.offsetLeft));
    }
    const response = scaleResponse(SPRINGS.spatial.response, maxShift, 320, 0.05);
    const shared = sampleSpring(
      0,
      0,
      1,
      { response, damping: 1 },
      { steps: 28, precision: 0.0025, velocityPrecision: 0.025, minMs: 185, maxMs: 290 },
    );
    for (const el of allCards) {
      const id = el.dataset.col;
      const left = action.before.get(id);
      if (id === action.id && action.replace) {
        animateSpring(
          el.querySelector(".scroll-tree"),
          shared.values.map((p, i) => ({
            opacity: i === shared.values.length - 1 ? 1 : +Math.min(1, p * 1.4).toFixed(3),
            transform:
              i === shared.values.length - 1
                ? "none"
                : "translate3d(0," + (6 * (1 - p)).toFixed(2) + "px,0)",
          })),
          shared.duration,
        );
      } else if (left === undefined && id === action.id) {
        animateSpring(
          el,
          shared.values.map((p, i) => ({
            opacity: i === shared.values.length - 1 ? 1 : +Math.min(1, p * 1.5).toFixed(3),
            transform:
              i === shared.values.length - 1
                ? "none"
                : "translate3d(" +
                  (-14 * (1 - p)).toFixed(2) +
                  "px,0,0) scale(" +
                  (0.985 + 0.015 * p).toFixed(4) +
                  ")",
          })),
          shared.duration,
        );
      } else if (left !== undefined && left !== el.offsetLeft) {
        const dx = left - el.offsetLeft;
        animateSpring(
          el,
          shared.values.map((p, i) => ({
            transform:
              i === shared.values.length - 1
                ? "none"
                : "translate3d(" + (dx * (1 - p)).toFixed(2) + "px,0,0)",
          })),
          shared.duration,
        );
      }
    }
  }, [cols]);
  return (id, action) => {
    if (!prefersMotion()) return;
    if (action === "copy" || action === "cut") {
      animateSpring(
        cards().find((el) => el.dataset.col === id),
        [
          { transform: "scale(1)" },
          { transform: "scale(0.982)", offset: 0.35 },
          { transform: "scale(1)" },
        ],
        180,
      );
      return;
    }
    pending.current = {
      id,
      replace: action === "replace",
      before: new Map(cards().map((el) => [el.dataset.col, el.offsetLeft])),
    };
  };
}

export function useColumnClipboard({
  book,
  index,
  closed,
  setClosed,
  canvas,
  agent,
  batch,
  commit,
  finish,
  dialog,
  notify,
  showCol,
}) {
  const [clip, setClip] = useState(null);
  const cutId = clip?.cutId;
  const motionFor = useColumnMotion(canvas, book.cols);
  useEffect(() => {
    if (cutId && (!index.has(cutId) || agent.locked(cutId))) setClip(null);
  }, [cutId, index, agent.job]);

  function run(action, id, confirmed = false) {
    const target = index.get(id);
    if (!target || target.parent || agent.locked(id)) {
      finish();
      return notify("Coluna indisponível.");
    }
    const col = target.item;
    const cols = book.cols.slice();
    if (action === "copy" || action === "cut") {
      setClip(action === "copy" ? { col, closed } : { cutId: id });
      batch.clear();
      finish();
      motionFor(id, action);
      return notify(
        action === "copy"
          ? "Coluna copiada"
          : "Coluna recortada. Cole no destino ou pressione Esc para cancelar.",
      );
    }
    if (action === "paste" && cutId) {
      const source = index.get(cutId);
      if (!source || source.parent || agent.locked(cutId)) {
        setClip(null);
        finish();
        return notify("A coluna de origem não está disponível.");
      }
      if (id === cutId || source.order === target.order + 1) {
        setClip(null);
        finish();
        return notify("A coluna foi mantida na posição atual.");
      }
      cols.splice(source.order, 1);
      cols.splice(cols.indexOf(col) + 1, 0, source.item);
      if (!commit({ ...book, cols })) return;
      motionFor(cutId, action);
      setClip(null);
      batch.clear();
      showCol(cutId, "nearest");
      return notify("Coluna movida", true);
    }
    const source = action === "duplicate" ? { col, closed } : clip;
    if (!source?.col) {
      finish();
      return notify("Copie uma coluna primeiro.");
    }
    const replace = action === "replace";
    if (replace && !confirmed) return dialog({ kind: "replaceColumn", id });
    const types = new Set(book.types.map((t) => t.id));
    const folds = new Set(closed);
    if (replace) for (const key of walk([col]).keys()) folds.delete(key);
    function clone(item) {
      const next = {
        ...item,
        id: uid(),
        items: item.items.map(clone),
        files: item.files.slice(),
      };
      if (source.closed.has(item.id)) folds.add(next.id);
      return next;
    }
    for (const { item, parent } of walk([source.col]).values()) {
      if (parent && !types.has(item.type)) {
        finish();
        return notify("Restaure o tipo antes de colar a coluna.");
      }
    }
    const next = {
      ...(replace ? col : source.col),
      id: replace ? id : uid(),
      items: source.col.items.map(clone),
    };
    cols.splice(target.order + (replace ? 0 : 1), replace ? 1 : 0, next);
    if (!commit({ ...book, cols })) return;
    motionFor(next.id, action);
    setClosed(folds);
    batch.clear();
    showCol(next.id, "nearest");
    notify(
      replace
        ? "Conteúdo substituído"
        : action === "duplicate"
          ? "Coluna duplicada"
          : "Coluna colada",
      true,
    );
  }

  function handle(e, id) {
    if (e.key === "Escape" && cutId) {
      setClip(null);
      notify("Recorte cancelado");
      return true;
    }
    if (
      !id ||
      !index.has(id) ||
      batch.list.length ||
      e.altKey ||
      e.shiftKey ||
      !(e.ctrlKey || e.metaKey) ||
      !getSelection().isCollapsed ||
      e.target.closest("[data-node]")
    )
      return false;
    const action = commands[e.key.toLowerCase()];
    if (!action) return false;
    if (!e.repeat) run(action, id);
    return true;
  }
  return {
    run,
    handle,
    cutId,
    source: clip?.col,
    available: !!clip,
    reset: () => setClip(null),
  };
}

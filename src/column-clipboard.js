import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { uid, walk } from "./model";

const motion = matchMedia("(prefers-reduced-motion: no-preference)");
const commands = {
  d: "duplicate",
  c: "copy",
  v: "paste",
  x: "cut",
  r: "replace",
};

function animate(el, frames) {
  if (!motion.matches || !el) return;
  el.getAnimations()
    .filter((a) => a.id === "column-action")
    .forEach((a) => a.cancel());
  el.animate(frames, {
    id: "column-action",
    duration: 210,
    easing: "cubic-bezier(.2,.8,.2,1)",
  });
}

function useColumnMotion(canvas, cols) {
  const pending = useRef(null);
  const cards = () => [...canvas.current.querySelectorAll(".card[data-col]")];
  useLayoutEffect(() => {
    const action = pending.current;
    pending.current = null;
    if (!action || !motion.matches) return;
    for (const el of cards()) {
      const id = el.dataset.col;
      const left = action.before.get(id);
      if (id === action.id && action.replace) {
        animate(el.querySelector(".scroll-tree"), [
          { opacity: 0, translate: "0 6px" },
          { opacity: 1, translate: "none" },
        ]);
      } else if (left === undefined && id === action.id) {
        animate(el, [
          { opacity: 0, translate: "-18px 0", scale: 0.98 },
          { opacity: 1, translate: "none", scale: 1 },
        ]);
      } else if (left !== undefined && left !== el.offsetLeft) {
        animate(el, [
          { translate: left - el.offsetLeft + "px 0" },
          { translate: "none" },
        ]);
      }
    }
  }, [cols]);
  return (id, action) => {
    if (!motion.matches) return;
    if (action === "copy" || action === "cut") {
      animate(
        cards().find((el) => el.dataset.col === id),
        [{ scale: 1 }, { scale: 0.978 }, { scale: 1 }],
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

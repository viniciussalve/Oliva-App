import { useRef, useState, useMemo, useEffect } from "react";
import { copy, draft, walk, stats, visibleIds } from "./model";

export function useBatch({
  book,
  index,
  closed,
  setClosed,
  change,
  commit,
  finish,
  dialog,
  notify,
  mobile,
  setActive,
  reveal,
  itemMotion,
}) {
  const [ids, setIds] = useState([]),
    anchor = useRef(null),
    clip = useRef([]);
  const ordered = useMemo(
    () => (ids.length ? book.cols.flatMap((c) => visibleIds(c, closed)) : []),
    [book, closed, !!ids.length],
  );
  const chosen = new Set(ids);
  const list = ordered.filter((id) => chosen.has(id));
  const marked = new Set(list);
  useEffect(() => {
    if (list.length !== ids.length) setIds(list);
  }, [ids, book, closed]);
  const roots = list.filter(
    (id) => !index.get(id)?.path.some((p) => marked.has(p.id)),
  );
  function clear() {
    setIds([]);
    anchor.current = null;
  }
  function select(id, e = {}) {
    const col = index.get(id)?.col;
    if (!col) return;
    setActive(col.id);
    if (
      e.shiftKey &&
      index.get(anchor.current)?.col === col &&
      ordered.includes(anchor.current)
    ) {
      const a = ordered.indexOf(anchor.current),
        z = ordered.indexOf(id);
      setIds([
        ...new Set([
          ...(e.ctrlKey || e.metaKey ? list : []),
          ...ordered.slice(Math.min(a, z), Math.max(a, z) + 1),
        ]),
      ]);
    } else {
      anchor.current = id;
      setIds(
        e.ctrlKey || e.metaKey
          ? marked.has(id)
            ? list.filter((i) => i !== id)
            : [...list, id]
          : [id],
      );
    }
  }
  const targets = (id) => (marked.has(id) ? roots : [id]);
  function copyItems(id) {
    const keys = targets(id);
    clip.current = keys
      .map((k) => index.get(k)?.item)
      .filter(Boolean)
      .map((item) => copy(item, false));
    finish();
    if (mobile) clear();
    notify(
      keys.length === 1 ? "Item copiado" : keys.length + " itens copiados",
    );
  }
  function focus(ids) {
    if (mobile) {
      clear();
      return;
    }
    setIds(ids);
    anchor.current = ids.at(-1);
    requestAnimationFrame(() =>
      document
        .querySelector(
          '.tree [data-node="' + CSS.escape(ids.at(-1)) + '"] .node-name',
        )
        ?.focus({ preventScroll: true }),
    );
  }
  function paste(id) {
    const dest = index.get(id);
    if (!dest?.parent || !clip.current.length) return;
    const types = new Set((book.types || []).map((t) => t?.id));
    function missing(n) {
      return (
        !n ||
        typeof n !== "object" ||
        !types.has(n.type) ||
        (Array.isArray(n.items) && n.items.some(missing))
      );
    }
    if (clip.current.some(missing))
      return notify("Restaure o tipo antes de colar.");
    const copies = clip.current.map((n) => copy(n));
    if (copies.some((n) => stats(n).depth + dest.path.length > 150))
      return notify("A hierarquia ficou longa demais.");
    itemMotion(copies);
    change((map) => {
      const r = map.get(id);
      if (!r?.parent) return;
      if (!Array.isArray(r.parent.items)) r.parent.items = [];
      const arr = r.parent.items;
      arr.splice(arr.indexOf(r.item) + 1, 0, ...copies);
    });
    focus(copies.map((n) => n.id));
    reveal(copies[0].id);
    notify(
      copies.length === 1 ? "Item colado" : copies.length + " itens colados",
      true,
    );
  }
  function duplicate(id) {
    const folds = new Set(closed),
      created = [];
    function mirror(a, b) {
      if (!a || !b) return;
      if (closed.has(a.id)) folds.add(b.id);
      const source = Array.isArray(a.items) ? a.items : [];
      const target = Array.isArray(b.items) ? b.items : [];
      source.forEach((c, i) => mirror(c, target[i]));
    }
    change((map) => {
      for (const k of targets(id)) {
        const r = map.get(k);
        if (!r?.parent) continue;
        if (!Array.isArray(r.parent.items)) r.parent.items = [];
        const arr = r.parent.items,
          n = copy(r.item);
        arr.splice(arr.indexOf(r.item) + 1, 0, n);
        mirror(r.item, n);
        created.push(n);
      }
    });
    itemMotion(created);
    setClosed(folds);
    focus(created.map((n) => n.id));
    notify(
      created.length === 1
        ? "Item duplicado"
        : created.length + " itens duplicados",
      true,
      true,
    );
  }
  function askDelete(id) {
    dialog({ kind: "deleteBatch", keys: targets(id) });
  }
  function remove(keys = []) {
    itemMotion([], keys);
    change((map) => {
      for (const k of keys) {
        const r = map.get(k);
        if (!r?.parent || !Array.isArray(r.parent.items)) continue;
        r.parent.items.splice(r.parent.items.indexOf(r.item), 1);
      }
    });
    clear();
    notify(keys.length === 1 ? "Item excluído" : "Itens excluídos", true);
  }
  function moveGroup(id, target, pos) {
    const keys = targets(id),
      b = draft(book),
      map = walk(b.cols),
      to = map.get(target);
    if (
      !to ||
      keys.some((k) => k === target || to.path.includes(map.get(k).item))
    )
      return notify("Escolha um destino fora da seleção.");
    const parent = pos === "inside" ? to.item : to.parent;
    const nodes = keys.map((k) => map.get(k).item);
    if (
      nodes.some(
        (n) => map.get(parent.id).path.length + 1 + stats(n).depth > 150,
      )
    )
      return notify("A hierarquia ficou longa demais.");
    for (const k of keys) {
      const r = map.get(k);
      r.parent.items.splice(r.parent.items.indexOf(r.item), 1);
    }
    parent.items.splice(
      pos === "inside"
        ? parent.items.length
        : parent.items.indexOf(to.item) + (pos === "after" ? 1 : 0),
      0,
      ...nodes,
    );
    const next = new Set(closed);
    for (const p of [...to.path, parent]) next.delete(p.id);
    itemMotion([]);
    setClosed(next);
    commit(b);
    setActive(to.col.id);
    clear();
    reveal(keys[0]);
    notify("Itens movidos", true, true);
  }
  function handle(e) {
    if (e.key === "Escape" && list.length) {
      clear();
      return true;
    }
    const line = e.target.closest(".tree [data-node]");
    if (
      !line ||
      !e.target.closest(".node-name") ||
      e.altKey ||
      !getSelection().isCollapsed
    )
      return false;
    const id = line.dataset.node;
    const cmd = e.ctrlKey || e.metaKey;
    if (e.key === "Delete") askDelete(id);
    else if (!cmd) return false;
    else if (e.key.toLowerCase() === "c") copyItems(id);
    else if (e.key.toLowerCase() === "d") {
      if (!e.repeat) duplicate(id);
    } else if (e.key.toLowerCase() === "v" && clip.current.length) paste(id);
    else return false;
    return true;
  }
  return {
    marked,
    list,
    clear,
    select,
    targets,
    copyItems,
    duplicate,
    paste,
    clip,
    askDelete,
    remove,
    moveGroup,
    handle,
  };
}

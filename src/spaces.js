import { createStore, get } from "idb-keyval";
import { column, initial, migrateTypes, types, uid, walk } from "./model";

const store = createStore("keyval-store", "keyval");
const indexKey = "oliva-spaces-v2",
  legacy = "oliva-space-v1";
const key = (id) => "oliva-book:" + id;
let writes = Promise.resolve();
const enqueue = (fn) => (writes = writes.catch(() => {}).then(fn));
export function flush() {
  return writes;
}

// Check the version and change both records in the same IndexedDB transaction.
function transaction(change) {
  return store(
    "readwrite",
    (s) =>
      new Promise((resolve, reject) => {
        let result;
        const tx = s.transaction;
        tx.oncomplete = () => resolve(result);
        tx.onabort = () =>
          reject(tx.error || Error("Não foi possível salvar."));
        const req = s.get(indexKey);
        req.onsuccess = () => {
          try {
            const catalog =
              req.result &&
              typeof req.result === "object" &&
              !Array.isArray(req.result)
                ? req.result
                : { last: null, spaces: [] };
            catalog.spaces = Array.isArray(catalog.spaces)
              ? catalog.spaces.filter(
                  (row) =>
                    row && typeof row === "object" && typeof row.id === "string",
                )
              : [];
            result = change(catalog, s);
            s.put(catalog, indexKey);
          } catch (error) {
            tx.abort();
            reject(error);
          }
        };
      }),
  );
}
function excerpt(item) {
  if (!item?.note) return null;
  let text = "",
    image = "";
  function collect(n) {
    if (!n || typeof n !== "object") return;
    if (n.type === "reference" && text.length < 220)
      text += (n.attrs?.title || n.attrs?.href || "") + " ";
    if (typeof n.text === "string" && n.text && text.length < 220)
      text += n.text.slice(0, 220);
    if (
      !image &&
      n.type === "image" &&
      typeof n.attrs?.src === "string" &&
      /^data:image\/(png|jpeg|webp|gif);base64,/i.test(n.attrs.src)
    )
      image = n.attrs.src;
    if (Array.isArray(n.content)) n.content.forEach(collect);
    if (n.type === "paragraph" || n.type === "heading") text += " ";
  }
  collect(item.note);
  text = text.trim().slice(0, 220);
  return text || image ? { title: item.title, text, image } : null;
}
let cachedSrc, cachedThumb;
async function thumbnail(src) {
  if (src === cachedSrc) return cachedThumb;
  try {
    const img = new Image();
    img.src = src;
    await img.decode();
    const canvas = document.createElement("canvas");
    canvas.width = 320;
    canvas.height = 160;
    if (!img.width || !img.height) return "";
    const scale = Math.max(320 / img.width, 160 / img.height),
      w = img.width * scale,
      h = img.height * scale;
    const ctx = canvas.getContext("2d");
    if (!ctx) return "";
    ctx.drawImage(img, (320 - w) / 2, (160 - h) / 2, w, h);
    cachedThumb = canvas.toDataURL("image/webp", 0.75);
    cachedSrc = src;
    return cachedThumb;
  } catch {
    return "";
  }
}
async function summarize(book, previous, dates, now) {
  const old = previous ? walk(previous.cols) : new Map();
  const recent = [],
    times = {};
  for (const { item } of walk(book.cols).values()) {
    if (!item.note) continue;
    const before = old.get(item.id)?.item.note;
    const changed =
      previous &&
      before !== item.note &&
      JSON.stringify(before) !== JSON.stringify(item.note);
    times[item.id] = changed ? now : dates?.[item.id] || 0;
    recent.push(item);
  }
  recent.sort((a, b) => times[b.id] - times[a.id]);
  const leaves = [];
  for (const item of recent) {
    const leaf = excerpt(item);
    if (!leaf) continue;
    if (leaf.image) leaf.image = await thumbnail(leaf.image);
    leaves.push(leaf);
    if (leaves.length === 2) break;
  }
  return { leaves, times };
}
function check(catalog, entry) {
  if (
    !entry ||
    catalog.spaces.find((s) => s.id === entry.id)?.version !== entry.version
  )
    throw Error(
      "O espaço mudou em outra janela. Reabra o Oliva antes de continuar.",
    );
}
function put(catalog, s, state) {
  const { id, version, book, edited, leaves } = state;
  const row = { id, version, name: book.name, edited, leaves };
  const at = catalog.spaces.findIndex((x) => x.id === id);
  if (at < 0) catalog.spaces.push(row);
  else catalog.spaces[at] = row;
  s.put(state, key(id));
}
export async function listSpaces() {
  const data = await get(indexKey, store);
  return Array.isArray(data?.spaces)
    ? data.spaces.filter(
        (row) => row && typeof row === "object" && typeof row.id === "string",
      )
    : [];
}
export async function readSpace(row) {
  if (!row?.id) throw Error("Não foi possível abrir esta versão do espaço.");
  const data = await get(key(row.id), store);
  if (
    !data?.book ||
    !Array.isArray(data.book.cols) ||
    !data.book.cols.length ||
    data.version !== row.version
  )
    throw Error("Não foi possível abrir esta versão do espaço.");
  return data;
}
export async function boot() {
  let catalog = await get(indexKey, store),
    fresh = false;
  if (!catalog) {
    const old = await get(legacy, store);
    const usable =
      old &&
      typeof old === "object" &&
      old.book &&
      typeof old.book === "object" &&
      Array.isArray(old.book.types) &&
      Array.isArray(old.book.cols) &&
      old.book.cols.length
        ? old
        : null;
    const data = usable || initial();
    data.book = migrateTypes(data.book);
    const state = {
      ...data,
      id: uid(),
      version: uid(),
      edited: null,
      ...(await summarize(data.book)),
    };
    catalog = await transaction((c, s) => {
      if (!c.spaces.length && !c.initialized) {
        c.initialized = true;
        c.last = state.id;
        put(c, s, state);
        fresh = !usable;
      }
      return c;
    });
  } else {
    const existing =
      catalog && typeof catalog === "object" && !Array.isArray(catalog)
        ? catalog
        : { last: null, spaces: [] };
    catalog = {
      ...existing,
      spaces: Array.isArray(existing.spaces)
        ? existing.spaces.filter(
            (row) =>
              row && typeof row === "object" && typeof row.id === "string",
          )
        : [],
    };
  }
  const last = catalog.spaces.find((x) => x.id === catalog.last);
  if (!last) return { spaces: catalog.spaces };
  const state = await readSpace(last);
  if (!state.book.cols?.length) throw Error("Quadro inválido");
  return { ...state, fresh };
}
export function saveSpace(session, data) {
  return enqueue(async () => {
    const { book } = data,
      now = Date.now();
    const changed =
      book !== session.book &&
      JSON.stringify(book) !== JSON.stringify(session.book);
    const preview = changed
      ? await summarize(book, session.book, session.times, now)
      : {};
    const state = {
      ...session,
      ...data,
      ...preview,
      edited: changed ? now : session.edited,
      version: uid(),
      fresh: false,
    };
    await transaction((c, s) => {
      check(c, session);
      put(c, s, state);
    });
    Object.assign(session, state);
  });
}
export async function openSpace(row) {
  cachedSrc = cachedThumb = null;
  const state = await readSpace(row);
  await transaction((c) => {
    check(c, row);
    c.last = row.id;
  });
  return state;
}
export async function createSpace(name) {
  const title =
    typeof name === "string" && name.trim() ? name.trim() : "Novo espaço";
  const col = column("Minha coluna");
  const state = {
    id: uid(),
    version: uid(),
    book: { name: title, format: "oliva-1", types: [...types], cols: [col] },
    active: col.id,
    closed: [],
    selected: null,
    tabs: [],
    times: {},
    leaves: [],
    edited: Date.now(),
  };
  await transaction((c, s) => {
    put(c, s, state);
    c.last = state.id;
  });
  return state;
}
export async function manage(row, action, name) {
  const state = await readSpace(row);
  if (action === "export") {
    const url = URL.createObjectURL(
      new Blob([JSON.stringify(state.book)], { type: "application/json" }),
    );
    const a = document.createElement("a");
    a.href = url;
    a.download =
      "Oliva-" +
      String(row.name ?? state.book.name ?? "Oliva").replace(
        /[^\p{L}\p{N} _-]/gu,
        "_",
      ).slice(0, 100) +
      ".json";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
    return;
  }
  if (action === "duplicate") {
    const ids = new Map(),
      times = {};
    for (const { item } of walk(state.book.cols).values()) {
      const id = uid();
      ids.set(item.id, id);
      if (item.note) times[id] = state.times?.[item.id] ?? 0;
      item.id = id;
    }
    state.book.templates?.forEach((t) => (t.id = uid()));
    state.id = uid();
    state.times = times;
    state.active = ids.get(state.active) || state.book.cols[0]?.id || null;
    state.closed = (Array.isArray(state.closed) ? state.closed : [])
      .map((x) => ids.get(x))
      .filter(Boolean);
    state.selected = null;
    state.tabs = [];
    name = String(row.name ?? state.book.name ?? "Oliva") + " (cópia)";
  }
  await transaction((c, s) => {
    check(c, row);
    if (action === "delete") {
      c.spaces = c.spaces.filter((x) => x.id !== row.id);
      if (c.last === row.id) c.last = null;
      s.delete(key(row.id));
    } else {
      state.book.name =
        typeof name === "string" && name.trim()
          ? name
          : row.name || state.book.name || "Meu espaço";
      state.version = uid();
      state.edited = Date.now();
      put(c, s, state);
    }
  });
  return state.id;
}

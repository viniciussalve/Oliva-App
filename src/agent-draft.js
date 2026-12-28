import { fold, node, stats, uid, walk } from "./model.js";

// Anchor preview-only rows to the preceding sibling that stayed in place.
export function reviewChildren(before, after, result, moved = new Set()) {
  if (!before?.items.length) return after.items;
  const positions = new Map(after.items.map((item, i) => [item.id, i]));
  const slots = new Map();
  let slot = 0;
  for (const [index, item] of before.items.entries()) {
    const origin = moved.has(item.id) && result.has(item.id) && positions.get(item.id) !== index;
    if (positions.has(item.id) && !origin) {
      slot = positions.get(item.id) + 1;
    } else if (origin || !result.has(item.id)) {
      if (!slots.has(slot)) slots.set(slot, []);
      const row = { ...item, items: [] };
      if (origin) row.moveOrigin = true;
      slots.get(slot).push(row);
    }
  }
  if (!slots.size) return after.items;
  const rows = [...(slots.get(0) || [])];
  after.items.forEach((item, i) => rows.push(item, ...(slots.get(i + 1) || [])));
  return rows;
}

function check(ok, message = "A proposta contém uma alteração inválida.") {
  if (!ok) throw Error(message);
}

const fields = {
  add: ["title", "type", "note", "parentId", "ref"],
  edit: ["id", "title", "type", "note"],
  move: ["id", "parentId", "index"],
  remove: ["id"],
  rename: ["title"],
};

const key = (id) =>
  typeof id === "string" &&
  /^[\w-]{1,100}$/.test(id) &&
  id !== "prototype" &&
  !Object.hasOwn(Object.prototype, id);

const hideData = (s) =>
  s.replace(/(?:data:[^\s,]*)?base64,\s*[\w+/=-]*/gi, "[dados omitidos]");

function validate(op, catalog) {
  check(
    op &&
      Object.getPrototypeOf(op) === Object.prototype &&
      Object.hasOwn(op, "op") &&
      typeof op.op === "string" &&
      Object.hasOwn(fields, op.op),
  );
  for (const name of Reflect.ownKeys(op)) {
    check(name === "op" || fields[op.op].includes(name));
    const v = op[name];
    if (name === "title")
      check(
        typeof v === "string" &&
          v.trim() &&
          v.length <= 500 &&
          !/[\r\n\0]/.test(v) &&
          hideData(v) === v,
      );
    if (name === "note")
      check(
        typeof v === "string" &&
          v.length <= 100000 &&
          !v.includes("\0") &&
          hideData(v) === v,
      );
    if (name === "type")
      check(key(v) && catalog.has(v), "Tipo de item desconhecido.");
    if ((name === "parentId" && v !== null) || name === "ref" || name === "id")
      check(key(v));
    if (name === "index") check(Number.isSafeInteger(v) && v >= 0);
  }
  if (op.op === "rename" || op.op === "add") check(Object.hasOwn(op, "title"));
  else check(Object.hasOwn(op, "id"));
  if (op.op === "edit")
    check(["type", "note", "title"].some((k) => Object.hasOwn(op, k)));
}

// Only the editable text crosses the boundary. Link targets and embedded
// objects are local, even when a reference has a human-readable title.
const textBlock = (n) => n.type === "paragraph" || n.type === "heading";
const inline = (n) => (n.type === "hardBreak" ? "\n" : n.text || "");
function blocks(doc) {
  if (!doc) return [];
  if (textBlock(doc)) return [(doc.content || []).map(inline).join("")];
  return (doc.content || []).flatMap(blocks);
}
const plain = (doc) => blocks(doc).join("\n");
export function snapshot(col, catalog, view = "full") {
  if (view === "summary") return {
    title: hideData(col.title),
    rootCount: col.items.length,
    types: [...catalog.keys()],
  };
  function item(n) {
    return {
      id: n.id,
      title: hideData(n.title),
      type: n.type,
      note: hideData(plain(n.note)),
      items: n.items.map(item),
    };
  }
  return {
    title: hideData(col.title),
    items: col.items.map(item),
    types: [...catalog.keys()],
  };
}

function member(index, id) {
  const entry = index.get(id);
  check(entry?.parent, "O item não pertence a esta coluna.");
  return entry;
}

function describe({item, parent, col}) {
  return {
    id: item.id,
    parentId: parent === col ? null : parent.id,
    title: hideData(item.title),
    type: item.type,
    childCount: item.items.length,
  };
}

export function queryColumn(col, {action, id, parentId, query, type, offset = 0, limit = 20}) {
  const index = walk([col]);
  if (action === "read_item") {
    const entry = member(index, id);
    const text = hideData(plain(entry.item.note));
    let end = Math.min(text.length, offset + 16000);
    if (end < text.length && /[\ud800-\udbff]/.test(text[end - 1])) end--;
    return {...describe(entry), note:text.slice(offset,end), nextOffset:end < text.length ? end : null};
  }
  let matches;
  if (action === "list_items") {
    const parent = parentId == null ? col : member(index, parentId).item;
    matches = parent.items.map(item => index.get(item.id));
  } else {
    check(action === "search");
    const words = fold(query).trim().split(/\s+/);
    matches = [...index.values()].filter(({item, parent}) => {
      if (!parent || (type && item.type !== type)) return false;
      const text = fold(hideData(item.title) + " " + hideData(plain(item.note)));
      return words.every(word => text.includes(word));
    });
  }
  const end = offset + limit;
  return {
    total: matches.length,
    items: matches.slice(offset, end).map(describe),
    nextOffset: end < matches.length ? end : null,
  };
}

export function organizeItems(col, {ids, parentId = null, groupTitle}) {
  const index = walk([col]);
  const selected = new Set(ids);
  check(selected.size === ids.length, "Há um item repetido na seleção.");
  const insideSelection = entry => entry.path.some(p => selected.has(p.id));
  for (const id of ids)
    check(!insideSelection(member(index, id)), "Selecione o grupo ou seu descendente, não ambos.");
  if (parentId !== null)
    check(!selected.has(parentId) && !insideSelection(member(index, parentId)),
      "Um item não pode ficar dentro de si mesmo.");
  const ops = [];
  if (groupTitle !== undefined) {
    const ref = uid();
    ops.push({op:"add", title:groupTitle, parentId, ref});
    parentId = ref;
  }
  return ops.concat(ids.map(id => ({op:"move", id, parentId})));
}

const paragraph = (text) => ({
  type: "paragraph",
  content: text ? [{ type: "text", text }] : [],
});

// Keep marks on the portions before and after a change, including links.
function replaceText(block, old, next) {
  if (old === next) return block;
  let start = 0,
    end = 0;
  const limit = Math.min(old.length, next.length);
  while (start < limit && old[start] === next[start]) start++;
  if (start && /[\ud800-\udbff]/.test(old[start - 1])) start--;
  while (
    end < limit - start &&
    old[old.length - end - 1] === next[next.length - end - 1]
  )
    end++;
  if (end && /[\udc00-\udfff]/.test(old[old.length - end])) end--;
  const left = [],
    middle = [],
    right = [];
  let pos = 0,
    cursor = start;
  for (const n of block.content || []) {
    const s = inline(n);
    const prefix = s.slice(0, Math.max(0, start - pos));
    const suffix = s.slice(Math.max(0, old.length - end - pos));
    if (prefix) left.push(prefix === s ? n : { ...n, text: prefix });
    if (suffix) right.push(suffix === s ? n : { ...n, text: suffix });
    // An intact marked run can be between two edits on the same line.
    if (n.marks?.length && !prefix && !suffix) {
      const at = next.indexOf(s, cursor);
      if (at >= 0 && at + s.length <= next.length - end) {
        middle.push(...paragraph(next.slice(cursor, at)).content, n);
        cursor = at + s.length;
      }
    }
    pos += s.length;
  }
  middle.push(...paragraph(next.slice(cursor, next.length - end)).content);
  const content = [];
  for (const n of [...left, ...middle, ...right]) {
    const prev = content.at(-1);
    if (
      n.type === "text" &&
      prev?.type === "text" &&
      JSON.stringify(prev.marks || []) === JSON.stringify(n.marks || [])
    )
      content[content.length - 1] = { ...prev, text: prev.text + n.text };
    else content.push(n);
  }
  return { ...block, content };
}

function rewrite(doc, next) {
  const old = blocks(doc);
  const lines = next ? next.split("\n") : [];
  if (!old.length && !doc)
    return next ? { type: "doc", content: lines.map(paragraph) } : null;
  // Anchor unchanged paragraphs and lists even if lines were inserted.
  const replacements = [];
  let cursor = 0;
  for (let i = 0; i < old.length; i++) {
    const span = old[i].split("\n").length;
    const match = (j) =>
      lines.slice(j, j + span).join("\n") === old[i] &&
      j + span <= lines.length;
    const before = [];
    if (!match(cursor)) {
      const extra = lines.length - cursor - (old.length - i);
      for (let j = cursor + 1; j <= cursor + Math.min(extra, 64); j++) {
        const prefix = old[i].slice(0, 12);
        const similar =
          prefix.length >= 5 &&
          !lines[cursor].startsWith(prefix) &&
          lines[j].startsWith(prefix) &&
          lines[j + 1] === old[i + 1];
        if (match(j) || similar) {
          before.push(...lines.slice(cursor, j).map(paragraph));
          cursor = j;
          break;
        }
      }
      if (
        extra < 0 &&
        old.slice(i + 1, i + 1 + Math.min(-extra, 64)).includes(lines[cursor])
      ) {
        replacements.push({ before });
        continue;
      }
    }
    if (match(cursor)) {
      replacements.push({ before, text: old[i] });
      cursor += span;
    } else replacements.push({ before, text: lines[cursor++] });
  }
  let i = 0;
  function rebuild(n) {
    if (textBlock(n)) {
      const { before, text } = replacements[i];
      const original = old[i++];
      if (text !== undefined) before.push(replaceText(n, original, text));
      return before;
    }
    if (!n.content) return [n];
    const content = n.content.flatMap(rebuild);
    if (!content.length) return [];
    if (
      ["listItem", "taskItem"].includes(n.type) &&
      content[0].type !== "paragraph"
    )
      content.unshift(paragraph(""));
    return [{ ...n, content }];
  }
  const content = [
    ...(doc.content || []).flatMap(rebuild),
    ...lines.slice(cursor).map(paragraph),
  ];
  const result = content.length ? { type: "doc", content } : null;
  check(
    plain(result) === next,
    "Não foi possível editar a nota mantendo a estrutura original.",
  );
  return result;
}

function removal(item) {
  let files = 0,
    images = 0,
    references = 0,
    notes = 0;
  function count(n) {
    if (n.type === "image") images++;
    if (n.type === "reference") references++;
    n.content?.forEach(count);
  }
  const subtree = walk([item]);
  for (const { item: n } of subtree.values()) {
    files += n.files?.length || 0;
    if (n.note) {
      notes++;
      count(n.note);
    }
  }
  return [
    [subtree.size - 1, "subitem", "subitens"],
    [notes, "nota", "notas"],
    [files, "anexo", "anexos"],
    [images, "imagem", "imagens"],
    [references, "referência", "referências"],
  ]
    .filter(([n]) => n)
    .map(([n, one, many]) => n + " " + (n === 1 ? one : many))
    .join(", ");
}

export function propose(col, catalog, ops) {
  check(Array.isArray(ops) && ops.length <= 200);
  const column = structuredClone(col),
    changes = [],
    aliases = new Map();
  const used = new Set([...walk([column]).keys(), ...catalog.keys()]);
  const label = (type) => catalog.get(type)?.title || type;
  for (const op of ops) {
    validate(op, catalog);
    const kind = op.op,
      title = op.title?.trim(),
      note = op.note?.replace(/\r\n?/g, "\n");
    if (kind === "rename") {
      if (title !== column.title)
        changes.push({
          kind,
          id: column.id,
          title,
          detail: "Coluna “" + column.title + "” → “" + title + "”",
        });
      column.title = title;
      continue;
    }
    const index = walk([column]);
    function find(id) {
      const entry = index.get(aliases.get(id) || id);
      check(
        entry?.parent,
        "O item não pertence a esta coluna ou já foi removido.",
      );
      return entry;
    }
    const target =
      op.parentId == null ? index.get(column.id) : find(op.parentId);
    const dest = target.item;
    if (kind === "add") {
      check(target.path.length < 159 && catalog.has(op.type || "item"));
      const item = node(title, op.type, [], rewrite(null, note || ""));
      check(!used.has(item.id));
      used.add(item.id);
      if (op.ref) {
        check(!used.has(op.ref), "Referência de item repetida.");
        aliases.set(op.ref, item.id);
        used.add(op.ref);
      }
      dest.items.push(item);
      changes.push({
        kind,
        id: item.id,
        title,
        detail: label(item.type) + " em “" + dest.title + "”",
        ...(note ? { before: "", after: note } : {}),
      });
      continue;
    }
    const { item, parent } = find(op.id),
      id = item.id;
    const position = parent.items.indexOf(item);
    if (kind === "edit") {
      const detail = [];
      if (title && item.title !== title) {
        detail.push("“" + item.title + "” → “" + title + "”");
        item.title = title;
      }
      if (op.type && op.type !== item.type) {
        detail.push(label(item.type) + " → " + label(op.type));
        item.type = op.type;
      }
      const change = { kind, id, title: item.title };
      if (note !== undefined && note !== plain(item.note)) {
        const before = plain(item.note);
        check(
          hideData(before) === before,
          "Esta nota contém dados incorporados no texto.",
        );
        item.note = rewrite(item.note, note);
        Object.assign(change, { before, after: note });
      }
      if (detail.length || change.before !== undefined)
        changes.push({ ...change, detail: detail.join(" · ") });
      continue;
    }
    parent.items.splice(position, 1);
    if (kind === "remove") {
      const counts = removal(item);
      changes.push({
        kind,
        id,
        title: item.title,
        detail:
          "De “" + parent.title + "”" + (counts ? " · inclui " + counts : ""),
      });
      continue;
    }
    check(
      item !== dest && !target.path.includes(item),
      "Um item não pode ficar dentro de si mesmo.",
    );
    check(target.path.length + stats(item).depth < 159);
    const at = op.index ?? dest.items.length;
    check(at <= dest.items.length, "Posição inválida na lista de destino.");
    dest.items.splice(at, 0, item);
    if (parent !== dest || position !== at)
      changes.push({
        kind,
        id,
        title: item.title,
        detail:
          "“" +
          parent.title +
          "” (" +
          (position + 1) +
          ") → “" +
          dest.title +
          "” (" +
          (at + 1) +
          ")",
      });
  }
  return { column, changes };
}

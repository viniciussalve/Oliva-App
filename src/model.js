export const uid = () =>
  crypto.randomUUID?.() ||
  Date.now().toString(36) + Math.random().toString(36).slice(2);
export const types = [
  ["item", "Item", "folder", "olive"],
  ["file", "Arquivo", "file", "blue"],
  ["person", "Pessoa", "person", "violet"],
  ["place", "Local", "place", "rust"],
  ["word", "Palavra", "word", "teal"],
  ["event", "Evento", "event", "orange"],
].map(([id, title, icon, color]) => ({ id, title, icon, color }));
export function node(title, type = "item", items = [], note = null) {
  return { id: uid(), title, type, items, note, files: [] };
}
export function column(title, items = []) {
  return { id: uid(), title, items };
}
export const fold = (s) =>
  String(s ?? "")
    .toLocaleLowerCase("pt-BR")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
export function walk(cols) {
  const map = new Map();
  function visit(item, parent, col, path) {
    if (!item || typeof item !== "object" || item.id == null) return;
    map.set(item.id, { item, parent, col, path });
    for (const child of Array.isArray(item.items) ? item.items : [])
      visit(child, item, col, [...path, item]);
  }
  for (const [order, c] of (Array.isArray(cols) ? cols : []).entries()) {
    visit(c, null, c, []);
    if (map.has(c?.id)) map.get(c.id).order = order;
  }
  return map;
}
export function stats(item) {
  let depth = 0,
    count = 0;
  function dive(n, d) {
    if (!n || typeof n !== "object") return;
    depth = Math.max(depth, d);
    for (const child of Array.isArray(n.items) ? n.items : []) {
      count++;
      dive(child, d + 1);
    }
  }
  dive(item, 0);
  return { depth, count };
}
export function copy(n, fresh = true) {
  if (!n || typeof n !== "object") return n;
  return {
    ...n,
    ...(fresh && n.pinned ? { pinned: false } : {}),
    id: fresh ? uid() : n.id,
    items: Array.isArray(n.items)
      ? n.items.map((k) => copy(k, fresh))
      : [],
    ...(Array.isArray(n.files) ? { files: n.files.slice() } : {}),
  };
}
// Os documentos do editor e os anexos são imutáveis entre operações.
export const draft = (b) =>
  b && typeof b === "object"
    ? {
        ...b,
        types: Array.isArray(b.types) ? b.types.slice() : [],
        cols: Array.isArray(b.cols)
          ? b.cols.map((c) => copy(c, false))
          : [],
      }
    : b;
export function move(cols, id, targetId, position = "inside") {
  const index = walk(cols),
    src = index.get(id),
    dest = index.get(targetId);
  if (!src?.parent || !dest || id === targetId || dest.path.includes(src.item))
    return false;
  const parent = position === "inside" ? dest.item : dest.parent;
  if (!parent) return false;
  src.parent.items.splice(src.parent.items.indexOf(src.item), 1);
  const i =
    position === "inside"
      ? parent.items.length
      : parent.items.indexOf(dest.item) + (position === "after" ? 1 : 0);
  parent.items.splice(i, 0, src.item);
  return true;
}
export function outline(value, type) {
  const root = { items: [] },
    stack = [[-1, root]];
  for (const line of String(value ?? "").split(/\r?\n/)) {
    const title = line
      .trim()
      .replace(/^[-*•]\s+/, "")
      .trim();
    if (!title) continue;
    const level = line.match(/^\s*/)[0].replace(/\t/g, "  ").length;
    while (stack.length > 1 && stack.at(-1)[0] >= level) stack.pop();
    const n = node(title, type);
    stack.at(-1)[1].items.push(n);
    if (stack.length < 50) stack.push([level, n]);
  }
  return root.items;
}
export function safeURL(raw) {
  if (typeof raw !== "string") return "";
  let v = raw.trim();
  if (!/^[a-z]+:/i.test(v)) v = "https://" + v;
  try {
    const u = new URL(v);
    return ["http:", "https:", "mailto:"].includes(u.protocol) ? u.href : "";
  } catch {
    return "";
  }
}
export const webURL = (raw) =>
  typeof raw === "string" && /^https?:\/\/\S+$/i.test(raw) ? safeURL(raw) : "";
export function plain(doc) {
  if (!doc || typeof doc !== "object") return "";
  if (doc.type === "reference")
    return [doc.attrs?.title, doc.attrs?.href]
      .filter((v) => typeof v === "string" && v)
      .join(" ");
  if (doc.text) return doc.text;
  return Array.isArray(doc.content)
    ? doc.content.map(plain).filter(Boolean).join(" ")
    : "";
}
// Preserve the stored hierarchy so unpinning restores the original position.
export function columnRows(col) {
  const pinned = [];
  function visit(n) {
    if (!n || typeof n !== "object") return;
    if (n.pinned) pinned.push(n);
    for (const child of Array.isArray(n.items) ? n.items : []) visit(child);
  }
  const items = Array.isArray(col?.items) ? col.items : [];
  items.forEach(visit);
  return [...pinned, ...items.filter((n) => n && !n.pinned)];
}
export function visibleIds(col, closed) {
  const ids = [];
  const hidden = closed || new Set();
  function visit(n) {
    if (!n || typeof n !== "object") return;
    ids.push(n.id);
    if (!hidden.has(n.id))
      for (const child of Array.isArray(n.items) ? n.items : []) {
        if (child && !child.pinned) visit(child);
      }
  }
  columnRows(col).forEach(visit);
  return ids;
}
export function migrateTypes(book) {
  if (
    !book ||
    typeof book !== "object" ||
    !Array.isArray(book.types) ||
    !book.types.some((t) => t?.id === "team")
  )
    return book;
  book.types = book.types.filter((t) => t?.id !== "team");
  for (const { item } of walk(book.cols).values())
    if (item.type === "team") item.type = "item";
  return book;
}
export function readBackup(raw) {
  const b = JSON.parse(raw);
  const check = (test) => {
    if (!test) throw Error("Arquivo de backup inválido.");
  };
  const string = (s) => {
    check(typeof s === "string" && s.trim().length > 0);
    return s;
  };
  check(b && typeof b === "object" && !Array.isArray(b));
  check(
    b.format === "oliva-1" &&
      Array.isArray(b.cols) &&
      b.cols.length > 0 &&
      Array.isArray(b.types),
  );
  const allowed = new Set(
    "doc text paragraph heading taskList taskItem bulletList orderedList listItem hardBreak image reference".split(
      " ",
    ),
  );
  function rich(n, d = 0) {
    check(
      n && typeof n === "object" && !Array.isArray(n) && d < 80 && allowed.has(n.type),
    );
    const r = { type: n.type };
    if (n.type === "text") {
      check(typeof n.text === "string" && n.text.length);
      r.text = n.text;
      if (n.marks != null) {
        check(Array.isArray(n.marks));
        r.marks = n.marks.map((m) => {
          check(
            m &&
              typeof m === "object" &&
              ["bold", "italic", "underline", "strike", "link", "code"].includes(
                m.type,
              ),
          );
          if (m.type === "link") {
            const href = safeURL(string(m.attrs?.href));
            check(href);
            return { type: "link", attrs: { href } };
          }
          return { type: m.type };
        });
      }
    }
    if (n.type === "reference") {
      const href = webURL(n.attrs?.href);
      check(href && !n.content);
      r.attrs = {
        href,
        title:
          typeof n.attrs?.title === "string" ? n.attrs.title.slice(0, 200) : "",
      };
    }
    if (n.type === "image") {
      const src = string(n.attrs?.src);
      check(/^data:image\/(png|jpeg|webp|gif);base64,[a-z0-9+/=]+$/i.test(src));
      r.attrs = { src };
    }
    if (n.type === "taskItem") r.attrs = { checked: !!n.attrs?.checked };
    if (n.type === "heading")
      r.attrs = {
        level: [1, 2, 3].includes(n.attrs?.level) ? n.attrs.level : 2,
      };
    if (
      ["paragraph", "heading"].includes(n.type) &&
      ["left", "center", "right"].includes(n.attrs?.textAlign)
    )
      r.attrs = { ...r.attrs, textAlign: n.attrs.textAlign };
    if (n.content != null) {
      check(Array.isArray(n.content));
      r.content = n.content.map((k) => rich(k, d + 1));
    }
    return r;
  }
  const used = new Set();
  function key(s) {
    check(/^[a-z0-9_-]{1,100}$/i.test(string(s)) && !used.has(s));
    used.add(s);
    return s;
  }
  const catalog = b.types.map((t) => {
    check(t && typeof t === "object" && !Array.isArray(t));
    return {
      id: key(t.id),
      title: string(t.title),
      icon: string(t.icon),
      color: string(t.color),
    };
  });
  const tids = new Set(catalog.map((t) => t.id));
  check(types.every((t) => tids.has(t.id)));
  function read(n, d = 0) {
    check(n && typeof n === "object" && !Array.isArray(n) && d < 160);
    check(Array.isArray(n.items));
    const x = {
      id: key(n.id),
      title: string(n.title),
      items: n.items.map((child) => read(child, d + 1)),
    };
    if (!d) return x;
    check(tids.has(n.type));
    if (n.note)
      check(
        typeof n.note === "object" &&
          !Array.isArray(n.note) &&
          n.note.type === "doc",
      );
    if (n.files != null) check(Array.isArray(n.files));
    return {
      ...x,
      ...(n.pinned === true ? { pinned: true } : {}),
      type: n.type,
      note: n.note ? rich(n.note) : null,
      files: (n.files || []).map((f) => {
        check(f && typeof f === "object");
        check(
          /^data:application\/octet-stream;base64,[a-z0-9+/=]*$/i.test(f.data),
        );
        return { name: string(f.name), data: f.data };
      }),
    };
  }
  function branch(items, d = 1) {
    check(Array.isArray(items) && d <= 160);
    return items.map((i) => {
      check(i && typeof i === "object" && !Array.isArray(i));
      check(tids.has(i.type));
      return {
        title: string(i.title),
        type: i.type === "team" ? "item" : i.type,
        items: branch(i.items, d + 1),
      };
    });
  }
  if (b.templates !== undefined) check(Array.isArray(b.templates));
  return migrateTypes({
    ...(b.templates
      ? {
          templates: b.templates.map((t) => {
            check(t && typeof t === "object" && !Array.isArray(t));
            return {
              id: key(t.id),
              title: string(t.title),
              items: branch(t.items),
            };
          }),
        }
      : {}),
    name: string(b.name),
    format: "oliva-1",
    cols: b.cols.map((c) => read(c)),
    types: catalog,
  });
}
export const structure = (items) =>
  items.map(({ title, type, items }) => ({
    title,
    type,
    items: structure(items),
  }));
export const materialize = (items) =>
  items.map((i) => node(i.title, i.type, materialize(i.items)));
export function initial() {
  const txt = (text, bold = false) => ({
    type: "text",
    text,
    ...(bold ? { marks: [{ type: "bold" }] } : {}),
  });
  const p = (...content) => ({ type: "paragraph", content });
  const note = (s) => ({ type: "doc", content: [p(txt(s))] });
  const person = (name, role) => node(name, "person", [], note(role));
  const file = (title) => node(title, "file");
  const event = (title) => node(title, "event");
  const place = (title) => node(title, "place");
  const word = (title) => node(title, "word");
  const folder = (name, ...kids) => node(name, "item", kids);
  const design = folder(
    "Design",
    person("Marina Lopes", "Direção de arte e identidade visual."),
    person("Pedro Costa", "Design de produto e prototipagem."),
    person("Clara Dias", "Pesquisa e experiência do usuário."),
  );
  design.note = {
    type: "doc",
    content: [
      p(
        txt("A equipe de design", true),
        txt(
          " cuida da experiência do produto, da pesquisa aos primeiros protótipos.",
        ),
      ),
      {
        type: "heading",
        attrs: { level: 3 },
        content: [txt("Próximos passos")],
      },
      {
        type: "taskList",
        content: [
          "Reunir as referências",
          "Validar o fluxo com a equipe",
          "Revisar o protótipo no celular",
        ].map((s, i) => ({
          type: "taskItem",
          attrs: { checked: i === 0 },
          content: [p(txt(s))],
        })),
      },
    ],
  };
  const org = folder(
    "Organização",
    folder("Produto", person("Sofia Reis", "Estratégia de produto.")),
    design,
    folder("Engenharia", person("João Lima", "Desenvolvimento.")),
    folder("Marketing", person("Bia Ramos", "Comunicação.")),
  );
  const studio = column("Estúdio", [
    org,
    folder("Encontros", event("Revisão semanal"), event("Oficina de ideias")),
    folder("Espaços", place("São Paulo"), place("Lisboa")),
    file("Guia do estúdio"),
  ]);
  const brand = folder(
    "Identidade visual",
    word("Paleta de cores"),
    word("Tipografia"),
    file("Manual da marca"),
  );
  const site = folder(
    "Novo site",
    file("Briefing"),
    folder("Pesquisa", file("Entrevistas"), file("Síntese")),
    folder("Protótipo", word("Navegação"), word("Acessibilidade")),
    event("Lançamento"),
  );
  const projects = column("Projetos", [
    site,
    brand,
    folder(
      "Exposição",
      place("Galeria Central"),
      person("Ana Martins", "Curadoria."),
      event("Abertura"),
    ),
    folder("Arquivo", file("Relatório anual")),
  ]);
  const refs = column("Referências", [
    folder(
      "Conceitos",
      word("Hierarquia visual"),
      word("Contraste"),
      word("Ritmo"),
      word("Espaço negativo"),
    ),
    folder(
      "Pessoas",
      person("Lina Bo Bardi", "Arquitetura e design."),
      person("Dieter Rams", "Design industrial."),
    ),
    folder("Lugares", place("MASP"), place("Instituto Moreira Salles")),
    folder(
      "Leituras",
      file("O design do dia a dia"),
      file("A linguagem das coisas"),
    ),
  ]);
  const book = {
    format: "oliva-1",
    name: "Meu espaço",
    types: [...types],
    cols: [studio, projects, refs],
  };
  const closed = [
    ...org.items.filter((n) => n !== design),
    ...site.items.filter((n) => n.items.length),
    projects.items[3],
    refs.items[3],
  ].map((n) => n.id);
  return { book, closed, active: studio.id, selected: null };
}

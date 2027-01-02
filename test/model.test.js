import test from "node:test";
import assert from "node:assert/strict";
import { allIcons, iconsById, quickIcons, searchIcons } from "../src/icons.js";
test("os Heroicons preservam os atalhos e os nomes dos backups", () => {
  assert.equal(quickIcons.length, 18);
  assert.equal(allIcons.length, 316);
  assert.equal(iconsById.size, allIcons.length);
  assert(allIcons.every((i) => i.Icon && i.label));
  assert(initial().book.types.every((t) => iconsById.has(t.icon)));
  assert.equal(searchIcons("lampada")[0].id, "idea");
  assert.equal(searchIcons("rocket launch")[0].id, "rocket-launch");
  const { book } = initial();
  book.types.push({
    id: "missao",
    title: "Missão",
    color: "olive",
    icon: "rocket-launch",
  });
  assert.deepEqual(readBackup(JSON.stringify(book)).types, book.types);
});
import {
  copy,
  column,
  suggestEmoji,
  initial,
  walk,
  draft,
  stats,
  move,
  outline,
  readBackup,
  plain,
  safeURL,
} from "../src/model.js";
test("a cópia conserva o nome e ganha IDs independentes", () => {
  const { book } = initial(),
    map = walk(book.cols);
  const a = [...map.values()].find(({ item }) => item.title === "Design").item,
    b = copy(a);
  b.items[0].title = "Mudança";
  b.note = null;
  assert.equal(a.title, b.title);
  assert.notEqual(a.items[0].title, b.items[0].title);
  assert.notEqual(a.items[0].id, b.items[0].id);
  assert(plain(a.note).includes("design"));
  assert.deepEqual(stats(a), { count: 3, depth: 1 });
});
test("a hierarquia não aceita ciclos", () => {
  const { book } = initial(),
    map = walk(book.cols);
  const a = [...map.values()].find(({ item }) => item.title === "Design").item;
  assert.equal(move(book.cols, a.id, a.items[0].id), false);
  assert.equal(move(book.cols, a.id, a.id), false);
  assert.equal(move(book.cols, a.id, book.cols[1].id), true);
  const { col } = walk(book.cols).get(a.items[0].id);
  assert.equal(col, book.cols[1]);
});
test("uma lista preserva recuos, itens repetidos e ordem", () => {
  const items = outline("A\n  B\n    C\n  B\nD\n\tE", "person");
  assert.equal(items.length, 2);
  assert.equal(items[1].items[0].title, "E");
  assert.deepEqual(stats(items[0]), { count: 3, depth: 2 });
  assert.equal(items[0].items[0].items[0].type, "person");
});
test("reordenar dentro da própria coluna mantém o histórico anterior", () => {
  const { book } = initial(),
    b = draft(book),
    c = b.cols[0],
    a = c.items[0],
    d = c.items[2];
  assert(move(b.cols, a.id, d.id, "after"));
  assert.equal(c.items[2].id, a.id);
  assert.equal(book.cols[0].items[0].id, a.id);
});
test("backup preserva toda a estrutura e rejeita IDs repetidos e links não suportados", () => {
  const { book } = initial();
  book.cols[0].emoji = "🎯";
  assert.deepEqual(readBackup(JSON.stringify(book)), book);
  assert.equal(copy(book.cols[0]).emoji, "🎯");
  book.cols.push(book.cols[0]);
  assert.throws(() => readBackup(JSON.stringify(book)));
  assert.equal(safeURL("javascript:alert(1)"), "");
});
test("backup preserva código indentado e citações formatadas", () => {
  const {book} = initial();
  const note = {type:"doc", content:[
    {type:"codeBlock", attrs:{language:"js"}, content:[{type:"text", text:"if (a < b) {\n  run();\n}"}]},
    {type:"blockquote", content:[{type:"paragraph", content:[
      {type:"text", text:"Uma frase", marks:[{type:"italic"}]},
    ]}]},
  ]};
  book.cols[0].items[0].note = note;
  assert.deepEqual(readBackup(JSON.stringify(book)).cols[0].items[0].note, note);
});
test("fixação persiste no backup e não se propaga a cópias", () => {
  const { book } = initial();
  book.cols[0].items[0].pinned = true;
  const item = draft(readBackup(JSON.stringify(book))).cols[0].items[0];
  assert.equal(item.pinned, true);
  assert.equal(copy(item).pinned, false);
});
test("o tipo antigo Equipe vira Item sem perder os dados do ramo", () => {
  const { book } = initial();
  const before = structuredClone(book);
  book.types.push({
    id: "team",
    icon: "team",
    title: "Equipe",
    color: "olive",
  });
  book.cols[0].items[0].type = "team";
  book.cols[0].items[0].items[1].type = "team";
  assert.deepEqual(readBackup(JSON.stringify(book)), before);
});

import { structure, materialize } from "../src/model.js";
test("modelo e cartões sobrevivem ao backup e mantêm cópias independentes", () => {
  const { book } = initial(),
    col = book.cols[1],
    root = col.items[0];
  root.pinned = true;
  root.files = [
    { name: "a", data: "data:application/octet-stream;base64,YQ==" },
  ];
  const card = {
    type: "reference",
    attrs: { href: "https://example.org/x", title: "Exemplo" },
  };
  root.note = { type: "doc", content: [card] };
  book.templates = [
    { id: "tm", title: "Projeto", items: structure(col.items) },
  ];
  const restored = readBackup(JSON.stringify(book));
  assert.deepEqual(restored.templates, book.templates);
  assert.match(plain(restored.cols[1].items[0].note), /Exemplo https/);
  const [a] = materialize(restored.templates[0].items),
    [b] = materialize(restored.templates[0].items);
  assert.notEqual(a.id, b.id);
  assert.equal(a.note, null);
  assert.deepEqual(a.files, []);
  assert.ok(!a.pinned);
  a.items.pop();
  assert.equal(b.items.length, root.items.length);
  card.attrs.href = "javascript:alert(1)";
  assert.throws(() => readBackup(JSON.stringify(book)));
});

test("emojis acompanham o nome e preservam escolhas e remoções no backup", () => {
  assert.equal(column("Minhas viagens").emoji, "✈️");
  assert.equal(suggestEmoji("MÚSICAS"), "🎵");
  assert.equal(suggestEmoji("Projetos"), "🚀");
  const first = column("Alpha");
  assert(first.emoji);
  assert.notEqual(suggestEmoji("Beta", [first]), first.emoji);
  const { book } = initial();
  book.cols.push(column("Livros", [], "⭐"), column("Projetos", [], ""));
  book.types.push({ id: "livro", title: "Livro", emoji: "📚", icon: "idea", color: "blue" });
  assert.deepEqual(readBackup(JSON.stringify(book)), book);
});

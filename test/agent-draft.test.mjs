import test from "node:test";
import assert from "node:assert/strict";
import { initial, types, readBackup } from "../src/model.js";
import { propose, snapshot, reviewChildren } from "../src/agent-draft.js";

test("review preserves order and shows moved rows only once at their origin", () => {
  const items = [..."abcdef"].map(id => ({id, items:[]}));
  const [a,b,c,d,e,f] = items;
  a.items.push({id:"nested"});
  const after = {items:[b,e]};
  const result = new Map([[b.id,b],[d.id,d],[e.id,e]]);
  const rows = reviewChildren({items},after,result,new Set(["d"]));
  assert.deepEqual(rows.map(n=>n.id), ["a","b","c","d","e","f"]);
  assert.deepEqual(rows.filter(n=>n.moveOrigin).map(n=>n.id),["d"]);
  assert.deepEqual(rows[0].items, []);
  assert.equal(a.items.length,1);
  assert.deepEqual(after.items,[b,e]);
  assert.deepEqual(reviewChildren({items:[c,f]},{items:[]},result),[c,f]);
});

test("reordering a group leaves a single inert origin without its descendants", () => {
  const items = [..."abc"].map(id => ({id,items:[]}));
  const [a,b,c] = items;
  b.items.push({id:"child"});
  const result = new Map(items.map(n=>[n.id,n]));
  const preview = order => reviewChildren({items},{items:order},result,new Set(["b"]))
    .map(n => n.moveOrigin ? [n.id,n.items.length] : n.id);
  assert.deepEqual(preview([b,a,c]),["b","a",["b",0],"c"]);
  assert.deepEqual(preview([a,c,b]),["a",["b",0],"c","b"]);
  assert.deepEqual(preview(items),["a","b","c"]);
  assert.equal(b.items.length,1);
});

const catalog = new Map(types.map((t) => [t.id, t]));
const col = initial().book.cols[0];
const org = col.items[0],
  design = org.items[1];
design.files.push({
  name: "secreto",
  data: "data:application/octet-stream;base64,QUJD",
});
design.note.content.splice(
  1,
  0,
  { type: "image", attrs: { src: "data:image/png;base64,QUJD" } },
  {
    type: "reference",
    attrs: { href: "https://example.org/", title: "privado" },
  },
);
const snap = (c) => snapshot(c, catalog);
const note = (c) => snap(c).items[0].items[1].note;
const run = (...ops) => propose(col, catalog, ops);

test("snapshot exposes only plain text and the local item hierarchy", () => {
  const s = snap(col);
  assert.deepEqual(
    s.types,
    types.map((t) => t.id),
  );
  assert.deepEqual(Object.keys(s.items[0]), [
    "id",
    "title",
    "type",
    "note",
    "items",
  ]);
  assert.doesNotMatch(
    JSON.stringify(s),
    /secreto|base64|QUJD|privado|example.org|marks|files/,
  );
  assert.match(note(col), /^A equipe de design cuida/);
});

test("draft preserves marks, media, headings, task state and original data", () => {
  const original = structuredClone(col);
  const after =
    "Introdução\n" +
    note(col).replace("cuida", "trata").replace("no celular", "no telefone");
  const { column, changes } = run({
    op: "edit",
    id: design.id,
    note: after,
    type: "event",
    title: "Design 2",
  });
  assert.equal(note(column), after);
  const result = column.items[0].items[1];
  const blocks = result.note.content;
  assert.deepEqual(blocks[1].content[0], design.note.content[0].content[0]);
  assert.deepEqual(blocks.slice(2, 5), design.note.content.slice(1, 4));
  assert.equal(blocks[5].content[0].attrs.checked, true);
  assert.equal(changes[0].before, note(col));
  assert.equal(changes[0].after, after);
  assert.match(changes[0].detail, /Design.*Evento/);
  assert.deepEqual(result.files, design.files);
  result.files[0].name = "outro";
  assert.deepEqual(col, original);
  readBackup(
    JSON.stringify({ format: "oliva-1", name: "Teste", types, cols: [column] }),
  );
});

test("clearing text retains images and references", () => {
  const { column } = run({ op: "edit", id: design.id, note: "" });
  assert.deepEqual(
    column.items[0].items[1].note.content,
    design.note.content.slice(1, 3),
  );
});

test("edits around an inline link retain its target locally", () => {
  const source = structuredClone(col);
  const link = {
    type: "text",
    text: "Oliva",
    marks: [{ type: "link", attrs: { href: "https://example.org/" } }],
  };
  source.items[0].note = {
    type: "doc",
    content: [
      {
        type: "paragraph",
        content: [
          { type: "text", text: "O " },
          link,
          { type: "text", text: " está pronto." },
        ],
      },
    ],
  };
  const { column } = propose(source, catalog, [
    { op: "edit", id: org.id, note: "Veja Oliva agora!" },
  ]);
  assert.deepEqual(column.items[0].note.content[0].content[1], link);
  assert.equal(snap(column).items[0].note, "Veja Oliva agora!");
});

test("local references, insertions, moves, renames, removals and review", () => {
  const { column, changes } = run(
    { op: "rename", title: "Equipe" },
    { op: "add", ref: "folder", title: "Arquivo" },
    { op: "add", title: "Novo", parentId: "folder", note: "a\nb" },
    { op: "move", id: design.id, parentId: "folder", index: 0 },
    { op: "remove", id: "folder" },
  );
  assert.equal(column.title, "Equipe");
  assert.equal(column.items[0].items.length, org.items.length - 1);
  assert.deepEqual(
    changes.map((c) => c.kind),
    ["rename", "add", "add", "move", "remove"],
  );
  assert.match(changes[3].detail, /Organização.*Arquivo/);
  assert.match(
    changes[4].detail,
    /5 subitens.*1 anexo.*1 imagem.*1 referência/,
  );
  assert.equal(new Set(changes.slice(0, 4).map((c) => c.id)).size, 4);
});

test("invalid changes fail atomically", () => {
  const original = structuredClone(col);
  for (const op of [
    { op: "move", id: org.id, parentId: design.id },
    { op: "move", id: org.id, parentId: org.id },
    { op: "move", id: org.id, index: 999 },
    { op: "remove", id: col.id },
    { op: "remove", id: "elsewhere" },
    { op: "add", title: "X", ref: design.id },
    { op: "add", title: "X", ref: "constructor" },
    { op: "edit", id: org.id, note: {} },
    { op: "edit", id: org.id, type: "bogus" },
    { op: "rename", title: " " },
    { op: "constructor" },
    null,
    JSON.parse('{"op":"rename","title":"A","__proto__":{}}'),
  ])
    assert.throws(() => run({ op: "rename", title: "Equipe" }, op));
  assert.throws(() =>
    run(
      { op: "remove", id: org.id },
      { op: "edit", id: design.id, title: "A" },
    ),
  );
  assert.deepEqual(col, original);
  assert.deepEqual(
    run({ op: "edit", id: design.id, note: note(col) }).changes,
    [],
  );
});

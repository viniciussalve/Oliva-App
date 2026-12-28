import { Reference } from "./reference";
import { fold, webURL } from "./model";
import React, { useLayoutEffect, useMemo, useRef, useState } from "react";
import { Editor, Extension, getSchema } from "@tiptap/core";
import { Plugin } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import StarterKit from "@tiptap/starter-kit";
import { TaskList, TaskItem } from "@tiptap/extension-list";
import Image from "@tiptap/extension-image";
import TextAlign from "@tiptap/extension-text-align";
import {
  BoldIcon,
  ItalicIcon,
  UnderlineIcon,
  ListBulletIcon,
  NumberedListIcon,
  CodeBracketIcon,
  ChatBubbleBottomCenterTextIcon,
  ArrowTurnDownLeftIcon,
  LinkIcon,
  PhotoIcon,
  PaperClipIcon,
  CheckCircleIcon,
  Bars3Icon,
  Bars3BottomLeftIcon,
  XMarkIcon,
  DocumentArrowDownIcon,
  H2Icon,
} from "@heroicons/react/24/outline";
import { ActionButton, FormattingToolbar } from "./oliva";
import {
  EllipsisHorizontalIcon,
  ChevronUpIcon,
} from "@heroicons/react/24/outline";
import { safeURL } from "./model";

// Alterar a caixa não deve focar o texto ou abrir o teclado virtual.
const NoteTaskItem = TaskItem.extend({
  addNodeView() {
    return ({ node, editor, getPos }) => {
      const row = document.createElement("li"),
        label = document.createElement("label"),
        input = document.createElement("input"),
        content = document.createElement("div");
      label.contentEditable = "false";
      input.type = "checkbox";
      label.append(input);
      row.append(label, content);
      function sync(current) {
        row.dataset.checked = String(current.attrs.checked);
        input.checked = current.attrs.checked;
        input.setAttribute(
          "aria-label",
          "Tarefa " + (current.textContent || "sem nome"),
        );
      }
      sync(node);
      label.onmousedown = (e) => e.preventDefault();
      input.onchange = () => {
        const pos = getPos();
        if (typeof pos !== "number") return;
        const { state, view } = editor;
        const item = state.doc.nodeAt(pos);
        if (item?.type === node.type)
          view.dispatch(
            state.tr.setNodeMarkup(pos, undefined, {
              ...item.attrs,
              checked: input.checked,
            }),
          );
      };
      return {
        dom: row,
        contentDOM: content,
        update(current) {
          if (current.type !== node.type) return false;
          sync(current);
          return true;
        },
        ignoreMutation(m) {
          return m.target === row || label.contains(m.target);
        },
        stopEvent(e) {
          return label.contains(e.target);
        },
      };
    };
  },
});
const codeTools = Extension.create({
  name: "codeTools",
  addProseMirrorPlugins() {
    return [new Plugin({ props: { nodeViews: { codeBlock: codeBlockView } } })];
  },
});

function codeBlockView(node, view, getPos) {
  const dom = document.createElement("div");
  const button = document.createElement("button");
  const pre = document.createElement("pre");
  const contentDOM = document.createElement("code");
  dom.className = "code-snippet";
  button.type = "button";
  button.contentEditable = "false";
  button.setAttribute("aria-live", "polite");
  button.textContent = "Copiar código";
  pre.spellcheck = false;
  pre.append(contentDOM);
  dom.append(button, pre);
  let timer;
  button.onmousedown = (e) => e.preventDefault();
  button.onclick = async () => {
    const pos = getPos();
    if (typeof pos !== "number") return;
    try {
      await navigator.clipboard.writeText(
        view.state.doc.nodeAt(pos).textContent,
      );
      button.textContent = "Copiado";
    } catch {
      button.textContent = "Falha ao copiar";
    }
    clearTimeout(timer);
    timer = setTimeout(() => (button.textContent = "Copiar código"), 1800);
  };
  return {
    dom,
    contentDOM,
    stopEvent: (e) => button.contains(e.target),
    ignoreMutation: (m) => button.contains(m.target),
    destroy: () => clearTimeout(timer),
  };
}
const extensions = [
  codeTools,
  Reference,
  StarterKit.configure({
    trailingNode: { notAfter: ["taskList"] },
    heading: { levels: [1, 2, 3] },
    horizontalRule: false,
    link: {
      openOnClick: false,
      autolink: true,
      defaultProtocol: "https",
      protocols: ["http", "https", "mailto"],
      isAllowedUri: (url) => /^(https?:|mailto:)/i.test(url),
    },
  }),
  TaskList,
  NoteTaskItem.configure({ nested: true }),
  Image.configure({ allowBase64: true }),
  TextAlign.configure({
    types: ["heading", "paragraph"],
    alignments: ["left", "center", "right"],
  }),
];
export function validateNote(note) {
  if (!note) return;
  getSchema(extensions).nodeFromJSON(note).check();
}
function fileData(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}
function wordCount(doc, from = 0, to = doc.content.size) {
  return doc.textBetween(from, to, " ", " ").match(/\S+/gu)?.length || 0;
}
const counts = new WeakMap();
function documentWords(doc) {
  let total = 0;
  doc.forEach(block => {
    if (!counts.has(block)) counts.set(block, wordCount(block));
    total += counts.get(block);
  });
  return total;
}

const quickCommands = [
  ["Título", H2Icon, "cabecalho", c => c.setHeading({level: 2})],
  ["Checklist", CheckCircleIcon, "tarefas", c => c.toggleTaskList()],
  ["Lista", ListBulletIcon, "marcadores", c => c.toggleBulletList()],
  ["Lista numerada", NumberedListIcon, "ordem", c => c.toggleOrderedList()],
  ["Bloco de código", CodeBracketIcon, "code", c => c.setCodeBlock()],
  ["Citação", ChatBubbleBottomCenterTextIcon, "quote", c => c.setBlockquote()],
  ["Link", LinkIcon, "url", "link"],
  ["Imagem", PhotoIcon, "foto", "image"],
  ["Anexar arquivo", PaperClipIcon, "anexo", "file"],
];

function slashRange({selection}) {
  const {empty, $from, from} = selection;
  if (!empty || !$from.parent.isTextblock || $from.parent.type.spec.code) return null;
  const prefix = $from.parent.textBetween(0, $from.parentOffset, "", node =>
    node.type.name === "hardBreak" ? "\n" : "\ufffc");
  const match = prefix.match(/(?:^|\n)\/(\p{L}[\p{L} ]{0,30}|)$/u);
  if (!match) return null;
  return {from: from - match[1].length - 1, to: from, query: fold(match[1])};
}

export function NoteEditor({ item, onEdit, onFile, dialog, notify, cursors }) {
  const root = useRef(),
    pick = useRef(),
    editor = useRef(),
    callbacks = useRef();
  callbacks.current = { onEdit, onFile, dialog, notify };
  const [, refresh] = useState(0);
  const [expanded, showMore] = useState(false);
  const [manual, setManual] = useState(false);
  const [focused, setFocused] = useState(false);
  const tools = useRef(null);
  const [slash, setSlash] = useState(null);
  const menu = useRef(null);
  function manageLink(ed) {
    const { from, to } = ed.state.selection;
    const current = ed.getAttributes("link").href;
    const label = ed.state.doc.textBetween(from, to, " ");
    callbacks.current.dialog({
      kind: "link",
      href: current || "",
      label,
      apply: (href, title) => {
        if (ed.isDestroyed) return;
        if (!href) {
          ed.chain().focus().extendMarkRange("link").unsetLink().run();
          return;
        }
        const url = safeURL(href);
        if (!url) return;
        if (current || label)
          ed.chain()
            .focus()
            .extendMarkRange("link")
            .setLink({ href: url })
            .run();
        else
          ed.chain()
            .focus()
            .insertContent({
              type: "text",
              text: title || url,
              marks: [{ type: "link", attrs: { href: url } }],
            })
            .unsetMark("link")
            .run();
      },
    });
  }
  async function attach(file, image) {
    const ed = editor.current;
    if (!file || !ed) return;
    if (file.size > 10 * 1024 * 1024)
      return notify("O limite é de 10 MB por arquivo.");
    try {
      const src = await fileData(file);
      if (ed.isDestroyed) return;
      if (image) {
        if (!/^data:image\/(jpeg|png|webp|gif);base64,/i.test(src))
          return notify("Escolha uma imagem PNG, JPG, GIF ou WebP.");
        ed.chain().focus().setImage({ src, alt: file.name }).run();
      } else
        callbacks.current.onFile({
          name: file.name,
          data: "data:application/octet-stream;base64," + src.split(",")[1],
        });
    } catch {
      notify("Não foi possível carregar o arquivo.");
    }
  }
  useLayoutEffect(() => {
    let decorated, decorations;
    const ed = new Editor({
      element: root.current,
      extensions,
      content: item.note || { type: "doc", content: [{ type: "paragraph" }] },
      editorProps: {
        // Marcar apenas os links que ocupam o parágrafo inteiro, sem mudar a nota salva.
        decorations({ doc }) {
          if (decorated === doc) return decorations;
          const links = [];
          doc.forEach((block, pos) => {
            if (block.type.name !== "paragraph" || block.childCount !== 1)
              return;
            const child = block.firstChild;
            if (
              child.isText &&
              child.marks.some((mark) => mark.type.name === "link")
            ) {
              links.push(
                Decoration.node(pos, pos + block.nodeSize, {
                  class: "note-link",
                }),
              );
            }
          });
          decorated = doc;
          decorations = DecorationSet.create(doc, links);
          return decorations;
        },
        attributes: {
          role: "textbox",
          "aria-label": "Notas",
          "aria-multiline": "true",
          spellcheck: "true",
        },
        handleDOMEvents: {
          beforeinput(view, event) {
            if (event.inputType !== "insertText" || event.isComposing ||
                !view.state.selection.$from.parent.type.spec.code || !event.data?.includes("\n")) return false;
            event.preventDefault();
            view.dispatch(view.state.tr.insertText(event.data.replace(/\r\n/g, "\n")).scrollIntoView());
            return true;
          },
        },
        handleKeyDown(view, e) {
          if (e.isComposing) return false;
          if (view.state.selection.$from.parent.type.spec.code) return false;
          if (e.altKey && e.key === "F10") {
            e.preventDefault();
            setManual(true);
            requestAnimationFrame(()=>tools.current?.querySelector("button")?.focus());
            return true;
          }
          if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
            e.preventDefault();
            manageLink(ed);
            return true;
          }
          return false;
        },
        handlePaste(view, e) {
          if (view.state.selection.$from.parent.type.spec.code) return false;
          const file = e.clipboardData?.files?.[0];
          if (file) {
            attach(file, file.type.startsWith("image/"));
            return true;
          }
          const href = webURL(e.clipboardData?.getData("text/plain")?.trim());
          if (href) {
            const { from, to } = view.state.selection;
            if (view.state.doc.textBetween(from, to).trim())
              return ed.chain().setLink({ href }).run();
            const label =
              e.clipboardData
                .getData("text/uri-list")
                .split(/\r?\n/)
                .find((l) => l.startsWith("# "))
                ?.slice(2, 202) || "";
            return ed.commands.insertContent([
              { type: "reference", attrs: { href, title: label } },
              { type: "paragraph" },
            ]);
          }
          return false;
        },
        handleClick(view, pos, e) {
          if (e.target.closest(".ref-card")) return false;
          const a = e.target.closest("a");
          if (!a) return false;
          e.preventDefault();
          ed.commands.setTextSelection(
            Math.min(pos, ed.state.doc.content.size - 1),
          );
          if (!ed.isActive("link"))
            ed.commands.setTextSelection(Math.max(1, pos - 1));
          manageLink(ed);
          return true;
        },
      },
      onUpdate: ({ editor, transaction }) => {
        const range = transaction.getMeta("paste") ? null : slashRange(editor.state);
        const existing = range && range.from < transaction.before.content.size &&
          transaction.before.textBetween(range.from, range.from + 1) === "/";
        setSlash(prev => range && (!existing || prev?.from === range.from)
          ? {...range, index:0} : null);
        callbacks.current.onEdit(editor.getJSON());
      },
      onTransaction: ({transaction}) => {
        if (transaction.docChanged || transaction.selectionSet || transaction.storedMarksSet)
          refresh(n => n + 1);
      },
    });
    const saved = cursors.get(item.id);
    if (saved && saved.to <= ed.state.doc.content.size) ed.commands.setTextSelection(saved);
    editor.current = ed;
    refresh((n) => n + 1);
    return () => {
      const {from,to} = ed.state.selection;
      cursors.set(item.id,{from,to});
      editor.current = null;
      ed.destroy();
    };
  }, [item.id]);
  const ed = editor.current;
  const doc = ed?.state.doc;
  const total = useMemo(() => doc ? documentWords(doc) : 0, [doc]);
  const empty = ed?.isEmpty && doc.childCount === 1 && doc.firstChild.type.name === "paragraph";
  const selection = ed?.state.selection;
  const hasText = focused && selection && !selection.empty &&
    !!ed.state.doc.textBetween(selection.from, selection.to);
  const inCode = !!selection?.$from.parent.type.spec.code;
  const visible = !inCode && (manual || hasText);
  const options = slash && !visible && focused && selection?.empty && selection.from === slash.to
    ? quickCommands.filter(([label,,alias]) => fold(label + " " + alias).includes(slash.query)) : [];
  const open = options.length > 0;
  function hintScroll(list) {
    list.toggleAttribute("data-more", list.scrollTop + list.clientHeight < list.scrollHeight - 1);
  }
  function choose([,,,format]) {
    setSlash(null);
    const chain = ed.chain().focus().deleteRange({from:slash.from, to:slash.to});
    if (typeof format === "function") format(chain).run();
    else {
      chain.run();
      run(format);
    }
  }
  useLayoutEffect(()=>{
    if (!open) return;
    const input = ed.view.dom;
    input.setAttribute("aria-controls","note-commands");
    input.setAttribute("aria-activedescendant","note-command-" + slash.index);
    const list = menu.current;
    const row = list.children[slash.index];
    if (row.offsetTop < list.scrollTop) list.scrollTop = row.offsetTop;
    else if (row.offsetTop + row.offsetHeight > list.scrollTop + list.clientHeight)
      list.scrollTop = row.offsetTop + row.offsetHeight - list.clientHeight;
    hintScroll(list);
    return ()=>{
      input.removeAttribute("aria-controls");
      input.removeAttribute("aria-activedescendant");
    };
  },[ed,open,slash]);
  const selected = hasText ? wordCount(doc, selection.from, selection.to) : 0;
  useLayoutEffect(()=>{
    if ((!visible && !open) || !ed) {
      showMore(false);
      return;
    }
    const float = open ? menu.current : tools.current;
    const host = root.current.parentElement;
    const scroll = host.closest(".details-scroll");
    function position(){
      if(ed.isDestroyed) return;
      const {from,to}=ed.state.selection;
      const a=ed.view.coordsAtPos(from), b=ed.view.coordsAtPos(to);
      const bounds=host.getBoundingClientRect();
      const viewport=scroll.getBoundingClientRect();
      const below = viewport.bottom - b.bottom - 12;
      const aboveRoom = a.top - viewport.top - 12;
      if(open) {
        float.style.maxHeight=Math.min(310,Math.max(48,below,aboveRoom))+"px";
        hintScroll(float);
      }
      const h=float.offsetHeight;
      const center=a.top===b.top ? (a.left+b.right)/2 : a.left;
      const x=Math.max(0,Math.min(center-bounds.left-float.offsetWidth/2,bounds.width-float.offsetWidth));
      const above=a.top-h-8;
      const y=open && below>=h ? b.bottom+6 : above>=viewport.top+3 ? above :
        b.bottom+h+8<viewport.bottom ? b.bottom+8 : viewport.top+3;
      float.style.left=x+"px";
      float.style.top=(y-bounds.top)+"px";
      float.style.visibility=b.bottom<viewport.top || a.top>viewport.bottom ? "hidden":"visible";
    }
    position();
    const observer=new ResizeObserver(position);
    observer.observe(float);
    observer.observe(host);
    scroll.addEventListener("scroll",position);
    return ()=>{observer.disconnect();scroll.removeEventListener("scroll",position)};
  },[ed,visible,selection,expanded,open]);
  const commands = [
    ["Negrito", BoldIcon, "bold", (c) => c.toggleBold()],
    ["Itálico", ItalicIcon, "italic", (c) => c.toggleItalic()],
    ["Sublinhado", UnderlineIcon, "underline", (c) => c.toggleUnderline()],
    ["Título", H2Icon, "heading", (c) => c.toggleHeading({ level: 2 })],
    ["Lista", ListBulletIcon, "bulletList", (c) => c.toggleBulletList()],
    ["Checklist", CheckCircleIcon, "taskList", (c) => c.toggleTaskList()],
    [
      "Alinhar",
      ed?.isActive({ textAlign: "center" }) ? Bars3BottomLeftIcon : Bars3Icon,
      { textAlign: "center" },
      (c) =>
        c.setTextAlign(
          ed.isActive({ textAlign: "center" }) ? "left" : "center",
        ),
    ],
    ["Link", LinkIcon, "link"],
    ["Imagem", PhotoIcon, "image"],
    ["Anexar arquivo", PaperClipIcon, null],
  ];
  function run(k, cmd) {
    if (!ed) return;
    if (cmd) cmd(ed.chain().focus()).run();
    else if (k === "link") manageLink(ed);
    else {
      pick.current.accept =
        k === "image" ? "image/jpeg,image/png,image/webp,image/gif" : "";
      pick.current.click();
    }
  }
  return (
    <div className="note"
      onFocus={()=>setFocused(true)}
      onBlur={e=>{
        if(!e.currentTarget.contains(e.relatedTarget)){
          setFocused(false);
          setManual(false);
          setSlash(null);
        }
      }}
      onKeyDownCapture={e=>{
        if(open && !e.nativeEvent.isComposing && !e.shiftKey && !e.ctrlKey && !e.metaKey && !e.altKey &&
          ["Escape","ArrowUp","ArrowDown","Enter"].includes(e.key)){
          e.preventDefault();
          e.stopPropagation();
          if(e.key==="Escape") setSlash(null);
          else if(e.key==="Enter") choose(options[slash.index]);
          else setSlash({...slash,index:(slash.index+(e.key==="ArrowDown"?1:-1)+options.length)%options.length});
          return;
        }
        if(e.key==="Escape" && visible && !e.nativeEvent.isComposing){
          e.stopPropagation();
          e.preventDefault();
          setManual(false);
          ed.chain().focus().setTextSelection(ed.state.selection.to).run();
        }
      }}>
      {open && <div ref={menu} id="note-commands" className="note-commands"
        onScroll={e=>hintScroll(e.currentTarget)}
        role="listbox" aria-label="Comandos da nota" onMouseDown={e=>e.preventDefault()}>
        {options.map(([name,Icon],i)=>
          <div key={name} id={"note-command-"+i} role="option" aria-selected={i===slash.index}
            onMouseMove={()=>{if(i!==slash.index)setSlash({...slash,index:i})}}
            onClick={()=>choose(options[i])}>
            <Icon aria-hidden="true"/>{name}
          </div>)}
      </div>}
      {visible && <div ref={tools} className="note-tools">
      <FormattingToolbar>
        {commands.map(([name, Icon, key, cmd], i) => {
          const active = !!(key && ed?.isActive(key));
          return (
            <ActionButton
              key={name}
              label={name}
              icon={Icon}
              aria-pressed={active}
              data-tool={i}
              variant={active ? "active" : "quiet"}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => run(key, cmd)}
            />
          );
        })}
        <ActionButton
          aria-expanded={expanded}
          label={expanded ? "Menos ferramentas" : "Mais ferramentas"}
          variant="quiet"
          icon={expanded ? ChevronUpIcon : EllipsisHorizontalIcon}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => showMore(!expanded)}
        />
      </FormattingToolbar></div>}
      {focused && !visible && empty && <ActionButton
        label="Ferramentas da nota" icon={EllipsisHorizontalIcon}
        variant="quiet" data-empty-tools=""
        onMouseDown={e=>e.preventDefault()} onClick={()=>setManual(true)}/>}
      <input
        type="file"
        hidden
        ref={pick}
        onChange={(e) => {
          attach(e.target.files[0], !!e.target.accept);
          e.target.value = "";
        }}
      />
      <div ref={root} onPointerDown={()=>setManual(false)} onInput={()=>setManual(false)}
        className={"rich" + (empty ? " empty" : "")} />
      {ed && !empty && <div className="note-footer">
        {inCode ? <ActionButton label="Sair do bloco de código" variant="quiet"
          title="Sair do bloco de código (Ctrl+Enter)" icon={ArrowTurnDownLeftIcon}
          onMouseDown={e=>e.preventDefault()}
          onClick={()=>ed.chain().focus().exitCode().run()}/> :
        <ActionButton label="Ferramentas da nota" variant="quiet"
          aria-expanded={!!visible} aria-keyshortcuts="Alt+F10"
          title="Ferramentas da nota (Alt+F10)"
          onMouseDown={e=>e.preventDefault()}
          onClick={()=>{
            if (hasText) ed.chain().focus().setTextSelection(selection.to).run();
            else ed.chain().focus().run();
            setManual(!visible);
          }}>Aa</ActionButton>}
        {!open && total > 0 && <span>{selected > 0 && selected + " de "}{total} {total === 1 ? "palavra" : "palavras"}</span>}
      </div>}
      {item.files.map((f, i) => (
        <div key={i} className="attachment">
          <a href={f.data} download={f.name}>
            <DocumentArrowDownIcon />
            {f.name}
          </a>
          <ActionButton
            variant="quiet"
            icon={XMarkIcon}
            label={"Remover " + f.name}
            onClick={() => onFile(null, i)}
          />
        </div>
      ))}
    </div>
  );
}

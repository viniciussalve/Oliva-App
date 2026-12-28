import React, { useRef, useLayoutEffect, useState } from "react";
import { Acao } from "./oliva";
import { smoothCorners } from "./corners";

import {
  XMarkIcon,
  FolderIcon,
  ChevronDownIcon,
  ChevronUpIcon,
  ChevronRightIcon,
  CheckIcon,
  PlusIcon,
  MagnifyingGlassIcon,
  ArrowUpRightIcon,
} from "@heroicons/react/24/outline";
import { fold, plain, uid, safeURL } from "./model";
import { allIcons, quickIcons, iconsById, searchIcons } from "./icons";
const colors = {
  olive: "Oliva",
  violet: "Violeta",
  blue: "Azul",
  teal: "Verde",
  orange: "Âmbar",
  rust: "Terracota",
  rose: "Rosa",
  gray: "Cinza",
};
export function Symbol({ type, title, avatar = true }) {
  const Icon = iconsById.get(type?.icon)?.Icon ?? FolderIcon;
  if (
    type?.id === "person" &&
    type.icon === "person" &&
    avatar &&
    typeof title === "string" &&
    title.trim()
  ) {
    const parts = title.trim().split(/\s+/).filter(Boolean);
    return (
      <span className="avatar" aria-hidden="true">
        {(
          parts[0].slice(0, 1) + (parts.length > 1 ? parts.at(-1)[0] : "")
        ).toUpperCase()}
      </span>
    );
  }
  return (
    <Icon
      className={
        "symbol " + (Object.hasOwn(colors, type?.color) ? type.color : "olive")
      }
      aria-hidden="true"
    />
  );
}
export function IconBtn({ label, icon, onClick, ...props }) {
  return (
    <Acao
      estilo="discreta"
      label={label}
      icon={icon}
      onClick={onClick}
      {...props}
    />
  );
}
export function Mark() {
  return (
    <span className="brand-mark" aria-hidden="true">
      <svg viewBox="0 0 32 32" fill="none">
        <path d="M7 24C7 13 14 6 26 6C26 18 19 25 8 25Z" fill="#f9f9eb" />
        <path
          d="M5 28L21 12"
          stroke="#596337"
          strokeWidth="2.15"
          strokeLinecap="round"
        />
      </svg>
    </span>
  );
}
export function Sheet({ title, close, children, extra, kind = "" }) {
  const ref = useRef();
  useLayoutEffect(() => {
    const n = ref.current;
    n.showModal();
    const stop = smoothCorners(n);
    const input = n.querySelector("[data-focus]");
    if (input) {
      input.focus();
      input.select?.();
    } else n.focus();
    return () => {
      stop?.();
      n.close();
    };
  }, []);
  return (
    <dialog
      className={"sheet " + kind}
      ref={ref}
      aria-label={title}
      tabIndex={-1}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
    >
      <div className="sheet-body">
        <header>
          <h2>{title}</h2>
          {extra}
          <IconBtn icon={XMarkIcon} label="Fechar janela" onClick={close} />
        </header>
        <div className="sheet-scroll">{children}</div>
      </div>
    </dialog>
  );
}
// O menu fica fora da área rolável da árvore, sem bloquear o restante do espaço.
export function ActionMenu({ title, anchor, close, children }) {
  const ref = useRef();
  const dismiss = useRef(close);
  dismiss.current = close;
  useLayoutEffect(() => {
    if (!anchor) return;
    const menu = ref.current;
    const stop = smoothCorners(menu);
    const { trigger, rect, point } = anchor;
    const edge = 8,
      gap = 4;
    const below = innerHeight - edge - rect.bottom - gap;
    const above = rect.top - edge - gap;
    const up = menu.offsetHeight > below && above > below;
    menu.style.maxHeight = Math.max(0, up ? above : below) + "px";
    const x =
      point ??
      (anchor.source?.endsWith("icon")
        ? rect.left
        : rect.right - menu.offsetWidth);
    const y = up ? rect.top - gap - menu.offsetHeight : rect.bottom + gap;
    menu.style.left =
      Math.max(edge, Math.min(x, innerWidth - menu.offsetWidth - edge)) + "px";
    menu.style.top = Math.max(edge, y) + "px";
    menu.style.transformOrigin =
      Math.max(
        0,
        Math.min(
          menu.offsetWidth,
          (point ?? (rect.left + rect.right) / 2) - parseFloat(menu.style.left),
        ),
      ) +
      "px " +
      (up ? "bottom" : "top");
    menu.querySelector("button:enabled")?.focus({ preventScroll: true });

    function outside(event) {
      if (menu.contains(event.target)) return;
      // O botão esquerdo também pode iniciar um arraste na própria linha.
      if (
        !trigger.contains(event.target) ||
        (event.type === "pointerdown" &&
          trigger.matches(".node-name, .ol-centro"))
      )
        dismiss.current();
    }
    function moved(event) {
      if (!menu.contains(event.target)) dismiss.current();
    }
    const resized = () => dismiss.current();
    document.addEventListener("pointerdown", outside, true);
    document.addEventListener("focusin", outside);
    document.addEventListener("scroll", moved, true);
    window.addEventListener("resize", resized);
    return () => {
      stop?.();
      document.removeEventListener("pointerdown", outside, true);
      document.removeEventListener("focusin", outside);
      document.removeEventListener("scroll", moved, true);
      window.removeEventListener("resize", resized);
      if (menu.contains(document.activeElement))
        trigger.focus({ preventScroll: true });
    };
  }, [anchor]);

  if (!anchor)
    return (
      <Sheet title={title} close={close}>
        {children}
      </Sheet>
    );
  function navigate(event) {
    const { key } = event;
    if (key === "Escape" || key === "Tab") {
      if (key === "Escape") event.preventDefault();
      event.stopPropagation();
      close();
      return;
    }
    const choices = Array.from(ref.current.querySelectorAll("button:enabled"));
    const index = choices.indexOf(document.activeElement);
    const step = { ArrowDown: 1, ArrowUp: -1, ArrowRight: 1, ArrowLeft: -1 }[
      key
    ];
    if (!step && key !== "Home" && key !== "End") return;
    event.preventDefault();
    const next =
      key === "Home"
        ? 0
        : key === "End"
          ? choices.length - 1
          : (index + step + choices.length) % choices.length;
    choices[next]?.focus();
  }
  return (
    <div
      ref={ref}
      id="action-menu"
      role="menu"
      className="action-menu"
      aria-label={title}
      onKeyDown={navigate}
    >
      <div className="menu-scroll">{children}</div>
    </div>
  );
}
export function Choice({
  icon: Icon,
  children,
  caption,
  action,
  danger = false,
  disabled = false,
  after,
  role,
}) {
  return (
    <button
      ref={smoothCorners}
      className={"choice" + (danger ? " danger" : "")}
      role={role}
      tabIndex={role === "menuitem" ? -1 : undefined}
      disabled={disabled}
      type="button"
      onClick={action}
    >
      {Icon && <Icon aria-hidden="true" />}
      <span>
        {children}
        {caption && <small>{caption}</small>}
      </span>
      {after}
    </button>
  );
}
export function Field({
  title,
  value = "",
  label = "Nome",
  placeholder,
  ok = "Salvar",
  submit,
  close,
}) {
  const [text, set] = useState(value ?? "");
  const trimmed = String(text ?? "").trim();
  return (
    <Sheet title={title} close={close}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (trimmed) submit(trimmed);
        }}
      >
        <label className="field">
          {label}
          <input
            placeholder={placeholder}
            data-focus
            value={text}
            onChange={(e) => set(e.target.value)}
          />
        </label>
        <button ref={smoothCorners} className="confirm" disabled={!trimmed}>
          {ok}
        </button>
      </form>
    </Sheet>
  );
}
export function LinkSheet({ data, close }) {
  const [url, set] = useState(data.href ?? ""),
    [title, label] = useState("");
  const safe = safeURL(url);
  return (
    <Sheet title={data.href ? "Editar link" : "Adicionar link"} close={close}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (safe) {
            data.apply(safe, title);
            close();
          }
        }}
      >
        <label className="field">
          Endereço
          <input
            data-focus
            inputMode="url"
            value={url}
            placeholder="https://"
            onChange={(e) => set(e.target.value)}
          />
        </label>
        {!data.label && !data.href && (
          <label className="field">
            Texto do link
            <input
              value={title}
              placeholder="Opcional"
              onChange={(e) => label(e.target.value)}
            />
          </label>
        )}
        {data.href && (
          <div className="inline">
            <a
              className="bare"
              href={safe || undefined}
              target="_blank"
              rel="noreferrer"
            >
              Abrir link <ArrowUpRightIcon />
            </a>
            <button
              ref={smoothCorners}
              type="button"
              className="bare danger"
              onClick={() => {
                data.apply("");
                close();
              }}
            >
              Remover link
            </button>
          </div>
        )}
        <button ref={smoothCorners} disabled={!safe} className="confirm">
          Aplicar
        </button>
      </form>
    </Sheet>
  );
}
function IconPicker({ icon, select, color }) {
  const [expanded, expand] = useState(false);
  const [query, search] = useState("");
  const toggle = useRef();
  useLayoutEffect(() => smoothCorners(toggle.current), []);
  const choices = expanded
    ? searchIcons(query)
    : quickIcons.some((i) => i.id === icon)
      ? quickIcons
      : [iconsById.get(icon) ?? quickIcons[0], ...quickIcons.slice(1)];

  function collapse() {
    expand(false);
    search("");
    toggle.current?.focus({ preventScroll: true });
  }
  function choose(id) {
    select(id);
    if (expanded) collapse();
  }
  return (
    <div className="field icon-picker">
      <div className="inline">
        <span>Ícone</span>
        <button
          type="button"
          className="browse-icons"
          ref={toggle}
          aria-expanded={expanded}
          aria-controls="type-icons"
          onClick={() => (expanded ? collapse() : expand(true))}
        >
          {expanded
            ? "Voltar aos atalhos"
            : "Heroicons (" + allIcons.length + ")"}
          {expanded ? <ChevronUpIcon /> : <ChevronDownIcon />}
        </button>
      </div>
      {expanded && (
        <div className="search-field">
          <MagnifyingGlassIcon />
          <input
            autoFocus
            type="search"
            value={query}
            aria-label="Buscar ícone"
            placeholder="Buscar ícone"
            onChange={(e) => search(e.target.value)}
            onKeyDown={(e) => {
              if (e.nativeEvent.isComposing) return;
              if (e.key === "Enter") {
                e.preventDefault();
                if (choices.length) choose(choices[0].id);
              } else if (e.key === "Escape") {
                e.preventDefault();
                if (query) search("");
                else collapse();
              }
            }}
          />
        </div>
      )}
      <div
        id="type-icons"
        role="group"
        aria-label="Ícones"
        key={expanded ? "all-" + query : "quick"}
        className={"symbols " + color + (expanded ? " all-icons" : "")}
      >
        {choices.map(({ id, Icon, label }) => (
          <button
            ref={smoothCorners}
            type="button"
            key={id}
            title={label}
            aria-label={label}
            aria-pressed={icon === id}
            onClick={() => choose(id)}
          >
            <Icon />
          </button>
        ))}
        {!choices.length && (
          <span className="muted" role="status">
            Nenhum ícone encontrado.
          </span>
        )}
      </div>
    </div>
  );
}
export function TypeForm({ types, submit, close }) {
  const [title, set] = useState(""),
    [icon, select] = useState("idea"),
    [color, paint] = useState("olive");
  const used = types.some((t) => fold(t.title) === fold(title.trim()));
  return (
    <Sheet title="Criar tipo" close={close}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!used && title.trim())
            submit({ id: uid(), title: title.trim(), icon, color });
        }}
      >
        <label className="field">
          Nome
          <input
            data-focus
            placeholder="Ex. Livro"
            value={title}
            onChange={(e) => set(e.target.value)}
          />
        </label>
        {used && <p>Esse tipo já existe.</p>}
        <IconPicker icon={icon} select={select} color={color} />
        <div className="field">
          Cor
          <div className="palette">
            {Object.entries(colors).map(([k, n]) => (
              <button
                ref={smoothCorners}
                type="button"
                className={k}
                key={k}
                aria-label={n}
                aria-pressed={color === k}
                onClick={() => paint(k)}
              >
                <span>{color === k && <CheckIcon />}</span>
              </button>
            ))}
          </div>
        </div>
        <button
          ref={smoothCorners}
          disabled={used || !title.trim()}
          className="confirm"
        >
          Criar tipo
        </button>
      </form>
    </Sheet>
  );
}
export function Result({ entry, choose, catalog }) {
  const { item, path } = entry;
  return (
    <button
      ref={smoothCorners}
      type="button"
      className="choice"
      onClick={() => choose(item)}
    >
      <Symbol type={catalog.get(item.type)} title={item.title} />
      <span>
        {item.title}
        <small>{path.map((k) => k.title).join("  /  ")}</small>
      </span>
      <ChevronRightIcon />
    </button>
  );
}
const typeTag = (t) => "@" + fold(t.title).trim().replace(/\s+/g, "-");
function matching(entries, query, catalog) {
  const terms = fold(query).trim().split(/\s+/);
  const tags = terms.filter((t) => t.startsWith("@"));
  const words = terms.filter((t) => !t.startsWith("@"));
  const types = [...catalog.values()];
  const allowed = new Set(
    tags.flatMap((tag) => {
      const exact = types.filter((t) => typeTag(t) === tag);
      return (
        exact.length ? exact : types.filter((t) => typeTag(t).startsWith(tag))
      ).map((t) => t.id);
    }),
  );
  return entries.filter(({ parent, item }) => {
    if (tags.length && !allowed.has(item.type)) return false;
    if (!parent) return false;
    const hay = fold(
      [item.title, catalog.get(item.type)?.title || "", plain(item.note)].join(
        " ",
      ),
    );
    return words.every((term) => hay.includes(term));
  });
}
export function Search({
  index,
  catalog,
  close,
  select,
  filtering = false,
  copying = false,
}) {
  const [q, set] = useState(filtering ? "@" : ""),
    [limit, more] = useState(40);
  const input = useRef();
  const token = fold(q).match(/(?:^|\s)(@\S*)$/)?.[1];
  const [cursor, highlight] = useState(-1);
  const options = token
    ? [...catalog.values()].filter(
        (t) => typeTag(t).startsWith(token) && typeTag(t) !== token,
      )
    : [];
  function complete(t) {
    set(q.slice(0, q.lastIndexOf("@")) + typeTag(t) + " ");
    more(40);
    highlight(-1);
    input.current.focus();
  }
  const results = matching([...index.values()], q, catalog);
  return (
    <Sheet
      title={copying ? "Copiar existente" : "Buscar no espaço"}
      close={close}
      kind="search-sheet"
    >
      <div className="search-field">
        <MagnifyingGlassIcon />
        <input
          data-focus
          type="search"
          aria-label={copying ? "Buscar existente" : "Busca"}
          value={q}
          ref={input}
          placeholder="Nome, notas ou @tipo"
          onChange={(e) => {
            set(e.target.value);
            highlight(-1);
            more(40);
          }}
          onKeyDown={(e) => {
            if (e.nativeEvent.isComposing) return;
            if (options.length && ["ArrowDown", "ArrowUp"].includes(e.key)) {
              e.preventDefault();
              const i =
                e.key === "ArrowDown"
                  ? (cursor + 1) % options.length
                  : cursor <= 0
                    ? options.length - 1
                    : cursor - 1;
              highlight(i);
              document
                .getElementById("filter-" + i)
                ?.scrollIntoView({ block: "nearest" });
              return;
            }
            if (e.key === "Enter") {
              e.preventDefault();
              if (
                options.length &&
                (cursor >= 0 || token === "@" || !results.length)
              )
                complete(options[Math.max(cursor, 0)]);
              else if (results[0]) select(results[0].item);
            }
          }}
        />
        {q && (
          <IconBtn
            icon={XMarkIcon}
            label="Limpar busca"
            onClick={() => {
              set("");
              highlight(-1);
              more(40);
              input.current.focus();
            }}
          />
        )}
      </div>
      {!!options.length && (
        <div
          className="type-options"
          role="group"
          aria-label="Filtrar por tipo"
        >
          {options.map((t, i) => (
            <button
              key={t.id}
              id={"filter-" + i}
              className={cursor === i ? "current" : ""}
              type="button"
              onClick={() => complete(t)}
            >
              <Symbol type={t} avatar={false} />
              {t.title}
            </button>
          ))}
        </div>
      )}
      {!results.length && (
        <p className="muted" role="status">
          Nenhum item encontrado.
        </p>
      )}
      {results.slice(0, limit).map((r) => (
        <Result key={r.item.id} entry={r} choose={select} catalog={catalog} />
      ))}
      {limit < results.length && (
        <button
          ref={smoothCorners}
          className="bare"
          onClick={() => more(limit + 40)}
        >
          Mostrar mais
        </button>
      )}
    </Sheet>
  );
}

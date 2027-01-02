import React, { useRef, useLayoutEffect, useState } from "react";
import { ActionButton } from "./oliva";
import { smoothCorners } from "./corners";
import { SPRINGS, prefersMotion, sampleSpring } from "./spring";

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
import { emojis } from "./emojis";
import { fold, plain, uid, safeURL, suggestEmoji } from "./model";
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
export const Symbol = React.memo(function Symbol({ type, title, avatar = true }) {
  if (type?.emoji)
    return <span className="symbol type-emoji" aria-hidden="true">{type.emoji}</span>;
  const Icon = iconsById.get(type?.icon)?.Icon ?? FolderIcon;
  if (type?.id === "person" && type.icon === "person" && avatar && title) {
    const parts = title.trim().split(/\s+/);
    const initials = [parts[0], parts.length > 1 ? parts.at(-1) : ""]
      .map((word) => Array.from(word)[0])
      .join("")
      .toUpperCase();
    return <span className="avatar" aria-hidden="true" data-initials={initials} />;
  }
  return (
    <Icon
      className={
        "symbol " + (Object.hasOwn(colors, type?.color) ? type.color : "olive")
      }
      aria-hidden="true"
    />
  );
});
export function IconButton({ label, icon, onClick, ...props }) {
  return (
    <ActionButton
      variant="quiet"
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
export function FolderArt({ leaves: [first, second] }) {
  return (
    <div className="folder-art" aria-hidden="true">
      <div className="folder-back" />
      {first && (
        <>
          {second && (
            <div className="folder-paper rear">
              <span>{second.title}</span>
            </div>
          )}
          <div className="folder-paper front">
            <strong>{first.title}</strong>
            {first.image && <img alt="" width="160" height="55" src={first.image} />}
            <span>{first.text}</span>
          </div>
        </>
      )}
      <div className="folder-cover">
        <Mark />
      </div>
    </div>
  );
}

export function Sheet({
  title, heading = title, close, children, extra, controls, footer, kind = "",
  busy = false, closeLabel = "Fechar janela", describedBy, scrollLabel,
}) {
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
      aria-describedby={describedBy}
      aria-busy={busy || undefined}
      tabIndex={-1}
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) close();
      }}
      onClick={(e) => {
        if (e.target === ref.current && !busy) close();
      }}
    >
      <div className="sheet-body">
        <header>
          <h2>{heading}</h2>
          {extra}
          <IconButton icon={XMarkIcon} label={closeLabel} disabled={busy} onClick={close} />
        </header>
        {controls}
        <div className="sheet-scroll" role={scrollLabel ? "region" : undefined}
          aria-label={scrollLabel} tabIndex={scrollLabel ? 0 : undefined}>
          {children}
        </div>
        {footer}
      </div>
    </dialog>
  );
}
// O menu fica fora da área rolável da árvore, sem bloquear o restante do espaço.
export function ActionMenu({ title, anchor, close, children, role = "menu" }) {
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
    const card = trigger.closest(".card")?.getBoundingClientRect();
    let x =
      point ??
      (anchor.source?.endsWith("icon")
        ? rect.left
        : rect.right - menu.offsetWidth);
    if (card && card.width >= menu.offsetWidth + 16) {
      if (
        point == null &&
        (anchor.source === "col-emoji-icon" || anchor.source === "column")
      ) {
        x = card.left + (card.width - menu.offsetWidth) / 2;
      } else {
        x = Math.max(
          card.left + 8,
          Math.min(x, card.right - menu.offsetWidth - 8),
        );
      }
    }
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
    const shift = up ? 4 : -4;
    let enterAnim = null;
    let enterSpring = null;
    if (prefersMotion()) {
      enterSpring = sampleSpring(0, 0, 1, SPRINGS.tactile, {
        steps: 22,
        precision: 0.003,
        velocityPrecision: 0.03,
        minMs: 145,
        maxMs: 210,
      });
      enterAnim = menu.animate(
        enterSpring.values.map((p, i) => ({
          opacity: i === enterSpring.values.length - 1 ? 1 : Math.min(1, p * 1.6),
          transform:
            i === enterSpring.values.length - 1
              ? "none"
              : "translate3d(0," +
                (shift * (1 - p)).toFixed(2) +
                "px,0) scale(" +
                (0.965 + 0.035 * p).toFixed(4) +
                ")",
        })),
        { duration: enterSpring.duration, id: "menu-enter" },
      );
    }
    const initial =
      menu.querySelector('button:enabled[aria-checked="true"]') ??
      menu.querySelector("button:enabled");
    if (initial) {
      initial.focus({ preventScroll: true });
      initial.scrollIntoView({ block: "nearest" });
    } else {
      menu.focus({ preventScroll: true });
    }

    function outside(event) {
      if (menu.contains(event.target)) return;
      // O botão esquerdo também pode iniciar um arraste na própria linha.
      if (
        !trigger.contains(event.target) ||
        (event.type === "pointerdown" &&
          trigger.matches(".node-name, .ol-row-content"))
      )
        dismiss.current();
    }
    // Focus can scroll an ancestor before opening the menu, with its scroll
    // event delivered a frame later. Ignore that already-accounted-for event.
    const offsets = new Map();
    for (let el = trigger.parentElement; el; el = el.parentElement) {
      offsets.set(el, [el.scrollLeft, el.scrollTop]);
    }
    function moved({ target }) {
      if (menu.contains(target)) return;
      const initialOffset = offsets.get(target);
      if (
        initialOffset &&
        target.scrollLeft === initialOffset[0] &&
        target.scrollTop === initialOffset[1]
      ) return;
      dismiss.current();
    }
    const resized = () => dismiss.current();
    document.addEventListener("pointerdown", outside, true);
    document.addEventListener("focusin", outside);
    document.addEventListener("scroll", moved, true);
    window.addEventListener("resize", resized);
    return () => {
      if (menu.isConnected && prefersMotion()) {
        const [startP, startV] =
          enterAnim && enterAnim.playState === "running" && enterSpring
            ? enterSpring.at(enterAnim.currentTime)
            : [1, 0];
        enterAnim?.cancel();
        const fading = menu.cloneNode(true);
        fading.inert = true;
        fading.removeAttribute("id");
        fading.removeAttribute("role");
        fading.style.pointerEvents = "none";
        fading.style.animation = "none";
        menu.after(fading);
        fading.firstElementChild.scrollTop = menu.firstElementChild.scrollTop;
        const exitSpring = sampleSpring(
          startP,
          startV,
          0,
          { response: 0.16, damping: 1 },
          { steps: 18, precision: 0.006, velocityPrecision: 0.05, minMs: 115, maxMs: 165 },
        );
        const exit = fading.animate(
          exitSpring.values.map((p, i) => ({
            opacity: i === exitSpring.values.length - 1 ? 0 : Math.max(0, Math.min(1, p)),
            transform:
              "translate3d(0," +
              (shift * (1 - p)).toFixed(2) +
              "px,0) scale(" +
              (0.965 + 0.035 * p).toFixed(4) +
              ")",
          })),
          { duration: exitSpring.duration },
        );
        exit.onfinish = exit.oncancel = () => fading.remove();
      } else {
        enterAnim?.cancel();
      }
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
      <Sheet title={title} close={close} kind="menu-sheet">
        {children}
      </Sheet>
    );
  function navigate(event) {
    const { key } = event;
    if (key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      close();
      return;
    }
    // A dialog can include links and scrollable text. Keep native keyboard navigation.
    if (role === "dialog") return;
    const choices = Array.from(ref.current.querySelectorAll("button:enabled"));
    if (event.target.matches("input, textarea")) {
      if (key === "ArrowDown" && choices.length) {
        event.preventDefault();
        choices[0].focus();
      }
      return;
    }
    if (key === "Tab") {
      if (ref.current.querySelector("input, textarea")) return;
      event.stopPropagation();
      close();
      return;
    }
    const index = choices.indexOf(document.activeElement);
    const inGrid = !!document.activeElement?.closest(".emoji-grid");
    const step = {
      ArrowDown: inGrid ? 6 : 1,
      ArrowUp: inGrid ? -6 : -1,
      ArrowRight: 1,
      ArrowLeft: -1,
    }[key];
    if (!step && key !== "Home" && key !== "End") return;
    event.preventDefault();
    const next =
      key === "Home"
        ? 0
        : key === "End"
          ? choices.length - 1
          : inGrid && (key === "ArrowDown" || key === "ArrowUp")
            ? Math.max(0, Math.min(choices.length - 1, index + step))
            : (index + step + choices.length) % choices.length;
    choices[next]?.focus();
  }
  return (
    <div
      ref={ref}
      id="action-menu"
      data-source={anchor.source}
      role={role}
      tabIndex={-1}
      className="action-menu"
      aria-label={title}
      onKeyDown={navigate}
    >
      <div className="menu-scroll">{children}</div>
    </div>
  );
}
export function ColumnEmojiPicker({ current, onSelect }) {
  const [query, setQuery] = useState("");
  const trimmed = query.trim();
  const normalized = fold(trimmed);
  const custom =
    trimmed && /\p{Extended_Pictographic}/u.test(trimmed)
      ? Array.from(new Intl.Segmenter("pt-BR", { granularity: "grapheme" }).segment(trimmed))[0]?.segment || ""
      : "";
  const matches = normalized
    ? emojis.filter(
        ([emoji, label, terms]) =>
          emoji === trimmed || fold(label + " " + terms).includes(normalized),
      )
    : emojis;
  return (
    <div className="emoji-picker">
      <div className="emoji-search">
        <MagnifyingGlassIcon aria-hidden="true" />
        <input
          type="text"
          aria-label="Buscar ou colar emoji"
          placeholder="Buscar ou colar emoji…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.nativeEvent.isComposing) {
              if (custom) {
                e.preventDefault();
                onSelect(custom);
              } else if (matches.length === 1) {
                e.preventDefault();
                onSelect(matches[0][0]);
              }
            }
          }}
        />
      </div>
      {custom && !matches.some(([emoji]) => emoji === custom) && (
        <Choice
          role="menuitem"
          action={() => onSelect(custom)}
        >
          Usar {custom}
        </Choice>
      )}
      {matches.length > 0 ? (
        <div className="emoji-grid" role="group" aria-label="Emojis sugeridos">
          {matches.map(([emoji, label]) => (
            <button
              key={emoji}
              ref={smoothCorners}
              type="button"
              className="emoji-option"
              role="menuitemradio"
              aria-checked={current === emoji}
              aria-label={label}
              title={label}
              onClick={() => onSelect(emoji)}
            >
              <span aria-hidden="true">{emoji}</span>
            </button>
          ))}
        </div>
      ) : (
        !custom && <p className="emoji-empty">Nenhum emoji encontrado. Cole qualquer emoji acima.</p>
      )}
      {current && (
        <>
          <hr />
          <Choice
            role="menuitem"
            icon={XMarkIcon}
            action={() => onSelect("")}
          >
            Remover emoji
          </Choice>
        </>
      )}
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
  ...props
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
      {...props}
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
  const [text, set] = useState(value);
  return (
    <Sheet title={title} close={close}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (text.trim()) submit(text.trim());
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
        <button ref={smoothCorners} className="confirm" disabled={!text.trim()}>
          {ok}
        </button>
      </form>
    </Sheet>
  );
}
export function LinkSheet({ data, close }) {
  const [url, set] = useState(data.href),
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
function IconPicker({ icon, select, color, emoji, pickEmoji, suggestion }) {
  const [view, setView] = useState("quick");
  const expanded = view === "icons";
  const showEmojis = view === "emojis";
  const [query, search] = useState("");
  const toggle = useRef();
  const emojiToggle = useRef();
  useLayoutEffect(() => smoothCorners(toggle.current), []);
  useLayoutEffect(() => smoothCorners(emojiToggle.current), []);
  // Keep the shortcut grid at 18 cells, including the suggested emoji.
  const shortcuts = quickIcons.slice(0, -1);
  const choices = expanded
    ? searchIcons(query)
    : shortcuts.some((i) => i.id === icon)
      ? shortcuts
      : [iconsById.get(icon), ...shortcuts.slice(1)];
  const preview = emoji || suggestion;
  const emojiChoices = showEmojis
    ? emojis
    : emojis.filter(([value]) => value === preview);

  function collapse() {
    setView("quick");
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
        <button
          className="browse-icons"
          type="button"
          ref={emojiToggle}
          aria-expanded={showEmojis}
          aria-controls="type-icons"
          onClick={() => {
            search("");
            setView(showEmojis ? "quick" : "emojis");
          }}
        >
          Emojis {showEmojis ? <ChevronUpIcon /> : <ChevronDownIcon />}
        </button>
        <button
          type="button"
          className="browse-icons"
          ref={toggle}
          aria-expanded={expanded}
          aria-controls="type-icons"
          onClick={() => {
            if (expanded) collapse();
            else setView("icons");
          }}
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
        aria-label={showEmojis ? "Emojis" : "Ícones"}
        key={expanded ? "all-" + query : "quick"}
        className={"symbols " + color + (expanded || showEmojis ? " all-icons" : "")}
      >
        {!expanded && emojiChoices.map(([value, label]) => (
          <button
            ref={smoothCorners}
            type="button"
            className="type-emoji"
            key={value}
            aria-label={"Emoji · " + label}
            title={label}
            aria-pressed={emoji === value}
            onClick={() => {
              pickEmoji(value);
              if (showEmojis) {
                setView("quick");
                emojiToggle.current?.focus();
              }
            }}
          >
            {value}
          </button>
        ))}
        {!showEmojis && choices.map(({ id, Icon, label }) => (
          <button
            ref={smoothCorners}
            type="button"
            key={id}
            title={label}
            aria-label={label}
            aria-pressed={!emoji && icon === id}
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
    [picked, pickEmoji] = useState(null),
    [color, paint] = useState("olive");
  const suggestion = suggestEmoji(title, types);
  const emoji = picked ?? suggestion;
  const used = types.some((t) => fold(t.title) === fold(title.trim()));
  return (
    <Sheet title="Criar tipo" close={close}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!used && title.trim())
            submit({ id: uid(), title: title.trim(), icon, color, ...(emoji ? { emoji } : {}) });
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
        <IconPicker
          icon={icon}
          select={(id) => { select(id); pickEmoji(""); }}
          color={color}
          emoji={emoji}
          pickEmoji={pickEmoji}
          suggestion={suggestion}
        />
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
export function Result({ entry, choose, catalog, option }) {
  const { item, path } = entry;
  return (
    <button
      ref={smoothCorners}
      type="button"
      className="choice"
      {...option}
      onClick={() => choose(item)}
    >
      <Symbol type={catalog.get(item.type)} title={item.title} />
      <span>
        <strong>{item.title}</strong>
        <small>{path.map((k) => k.title).join(" / ")}</small>
      </span>
      <ChevronRightIcon />
    </button>
  );
}
const typeTag = (t) => "@" + fold(t.title).trim().replace(/\s+/g, "-");
const searchText = new WeakMap();
function matching(entries, query, catalog) {
  const terms = fold(query).trim().split(/\s+/).filter(Boolean);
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
    if (!words.length) return true;
    const type = catalog.get(item.type)?.title || "";
    let cached = searchText.get(item);
    if (!cached || cached.type !== type) {
      cached = {type, text:fold([item.title, type, plain(item.note)].join(" "))};
      searchText.set(item, cached);
    }
    return words.every((term) => cached.text.includes(term));
  });
}
export function Search({
  index,
  catalog,
  close,
  select: choose,
  history,
  filtering = false,
  copying = false,
}) {
  const [q, set] = useState(filtering ? "@" : ""),
    [limit, more] = useState(40);
  const input = useRef();
  const list = useRef();
  const [recent, setRecent] = useState(history?.current ?? []);
  function select(item) {
    const term = q.trim();
    if (history && term && term.length <= 100)
      history.current = [term, ...recent.filter(t => fold(t) !== fold(term))].slice(0, 3);
    choose(item);
  }
  const token = fold(q).match(/(?:^|\s)(@\S*)$/)?.[1];
  const [cursor, highlight] = useState(-1);
  const options = token
    ? [...catalog.values()].filter(
        (t) => typeTag(t).startsWith(token) && typeTag(t) !== token,
      )
    : [];
  function update(value) {
    set(value);
    more(40);
    highlight(-1);
    list.current.parentElement.scrollTop = 0;
  }
  function complete(t) {
    update(q.slice(0, q.lastIndexOf("@")) + typeTag(t) + " ");
    input.current.focus();
  }
  const results = React.useMemo(
    () => matching([...index.values()], q, catalog),
    [index, q, catalog],
  );
  const count = options.length + Math.min(limit, results.length);
  const active = cursor >= 0 && cursor < count ? cursor : -1;
  function option(i) {
    return {
      id: "search-option-" + i,
      role: "option",
      tabIndex: -1,
      "aria-selected": active === i,
    };
  }
  function navigate(e) {
    if (e.nativeEvent.isComposing) return;
    if (count && (e.key === "ArrowDown" || e.key === "ArrowUp")) {
      e.preventDefault();
      const next =
        e.key === "ArrowDown"
          ? (active + 1) % count
          : active <= 0
            ? count - 1
            : active - 1;
      highlight(next);
      document
        .getElementById(option(next).id)
        ?.scrollIntoView({ block: "nearest" });
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (active >= 0) {
        if (active < options.length) complete(options[active]);
        else select(results[active - options.length].item);
      } else if (options.length && (token === "@" || !results.length)) {
        complete(options[0]);
      } else if (results.length) select(results[0].item);
    }
  }
  const controls = (
    <div className="search-field">
      <MagnifyingGlassIcon aria-hidden="true" />
      <input
        data-focus
        type="search"
        role="combobox"
        aria-controls="search-options"
        aria-expanded="true"
        aria-autocomplete="list"
        aria-activedescendant={active >= 0 ? option(active).id : undefined}
        aria-label={copying ? "Buscar existente" : "Busca"}
        value={q}
        ref={input}
        placeholder="Nome, notas ou @tipo"
        onChange={(e) => update(e.target.value)}
        onKeyDown={navigate}
      />
      {q && (
        <IconButton
          icon={XMarkIcon}
          label="Limpar busca"
          onClick={() => {
            update("");
            input.current.focus();
          }}
        />
      )}
    </div>
  );
  return (
    <Sheet
      title={copying ? "Copiar existente" : "Buscar no espaço"}
      close={close}
      kind="search-sheet"
      controls={controls}
    >
      {!q && !!recent.length && <div className="recent-search" role="group" aria-label="Buscas recentes">
        <span>Recentes</span>
        {recent.map(term=><button key={term} className="bare ellipsis"
          onClick={()=>{update(term);input.current.focus()}}>{term}</button>)}
        <IconButton label="Limpar buscas recentes" icon={XMarkIcon}
          onClick={()=>{history.current=[];setRecent([]);input.current.focus()}}/>
      </div>}
      <div
        id="search-options"
        ref={list}
        role="listbox"
        aria-label="Resultados"
      >
        {!!options.length && (
          <div
            className="type-options"
            role="group"
            aria-label="Filtrar por tipo"
          >
            {options.map((t, i) => (
              <button
                key={t.id}
                {...option(i)}
                type="button"
                onClick={() => complete(t)}
              >
                <Symbol type={t} avatar={false} />
                {t.title}
              </button>
            ))}
          </div>
        )}
        {results.slice(0, limit).map((r, i) => (
          <Result
            key={r.item.id}
            entry={r}
            choose={select}
            catalog={catalog}
            option={option(options.length + i)}
          />
        ))}
      </div>
      {!results.length && !options.length && (
        <p className="muted" role="status">
          <strong>Nenhum item encontrado.</strong>
          Tente outro nome ou remova um filtro.
        </p>
      )}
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

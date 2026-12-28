import React, { useState } from "react";
import {
  ChevronDownIcon,
  ChevronRightIcon,
  XMarkIcon,
  LinkIcon,
  CheckIcon,
  FolderIcon,
  DocumentTextIcon,
  UserIcon,
  DocumentDuplicateIcon,
  BoldIcon,
  ItalicIcon,
  UnderlineIcon,
  Bars3BottomLeftIcon,
  Bars3Icon,
  ListBulletIcon,
  PhotoIcon,
} from "@heroicons/react/24/outline";
import "./oliva.css";
import { smoothCorners } from "./corners";

/** Ação com ícone, texto ou os dois. Use label para botões sem texto. */
export function ActionButton({
  children,
  label,
  icon: Icon,
  variant = "secondary",
  ...props
}) {
  return (
    <button
      type="button"
      ref={smoothCorners}
      className={"ol-action " + variant}
      aria-label={label}
      title={label}
      {...props}
    >
      {Icon && <Icon aria-hidden="true" />}
      {children}
    </button>
  );
}

/** Sem opções, funciona como etiqueta. Com opções, usa o seletor nativo. */
export function TypeTag({ children, tone = "oliva", options = [], onChange }) {
  return (
    <span ref={smoothCorners} className={"ol-type " + tone}>
      {children}
      {options.length > 0 && (
        <>
          <ChevronDownIcon aria-hidden="true" />
          <select
            aria-label="Tipo"
            value={children}
            onChange={(e) => onChange?.(e.target.value)}
          >
            {options.map((o) => (
              <option key={o}>{o}</option>
            ))}
          </select>
        </>
      )}
    </span>
  );
}

/** A expansão é independente da seleção. O conteúdo aceita qualquer nó React. */
export function TreeRow({
  children,
  state = "default",
  icon: Icon,
  expanded,
  onToggle,
  showArrow = false,
  rowProps,
  after,
  onClick,
  ...props
}) {
  const Tag = onClick ? "button" : "div";
  return (
    <div className={"ol-row " + state} {...rowProps}>
      {onToggle && (
        <ActionButton
          variant="quiet"
          icon={expanded ? ChevronDownIcon : ChevronRightIcon}
          label={
            (expanded ? "Recolher " : "Expandir ") +
            (typeof children === "string" ? children : "ramo")
          }
          aria-expanded={expanded}
          onClick={onToggle}
        />
      )}
      <Tag
        className="ol-row-content"
        {...(onClick ? { type: "button", onClick } : {})}
        {...props}
      >
        {Icon && <Icon aria-hidden="true" />}
        <span>{children}</span>
        {showArrow && <ChevronRightIcon className="ol-arrow" aria-hidden="true" />}
      </Tag>
      {after}
    </div>
  );
}

export function TaskCheckbox({
  children,
  checked,
  defaultChecked = false,
  onChange,
  disabled = false,
}) {
  const [localChecked, setLocalChecked] = useState(defaultChecked);
  return (
    <label className="ol-task">
      <input
        type="checkbox"
        disabled={disabled}
        checked={checked ?? localChecked}
        onChange={(e) => {
          setLocalChecked(e.target.checked);
          onChange?.(e.target.checked);
        }}
      />
      <span className="ol-checkbox">
        <CheckIcon aria-hidden="true" />
      </span>
      <span>{children}</span>
    </label>
  );
}

const formats = [
  [
    ["Negrito", BoldIcon],
    ["Itálico", ItalicIcon],
    ["Sublinhado", UnderlineIcon],
  ],
  [["Cor", null]],
  [
    ["À esquerda", Bars3BottomLeftIcon],
    ["Centralizar", Bars3Icon],
    ["Lista", ListBulletIcon],
  ],
  [
    ["Link", LinkIcon],
    ["Imagem", PhotoIcon],
  ],
];
/** onAction recebe o nome do comando. */
export function FormattingToolbar({ activeFormats = [], onAction, children }) {
  return (
    <div
      ref={smoothCorners}
      className="ol-toolbar"
      role="group"
      aria-label="Formatação"
    >
      {children ??
        formats.map((group, i) => (
          <div key={i}>
            {group.map(([name, Icon]) => (
              <ActionButton
                key={name}
                icon={Icon}
                label={name}
                variant={activeFormats.includes(name) ? "active" : "quiet"}
                aria-pressed={activeFormats.includes(name)}
                onClick={() => onAction?.(name)}
              >
                {!Icon && <span className="ol-color" />}
              </ActionButton>
            ))}
          </div>
        ))}
    </div>
  );
}

export function Notes({ children, subtitle, tasks, link }) {
  return (
    <div className="ol-notes">
      {children && <div className="ol-paragraph">{children}</div>}
      {tasks && (
        <div className="ol-tasks">
          {subtitle && <strong>{subtitle}</strong>}
          {tasks}
        </div>
      )}
      {link && (
        <div className="ol-link">
          <LinkIcon aria-hidden="true" />
          {link}
        </div>
      )}
    </div>
  );
}
export function Structure({
  title = "Estrutura",
  summary,
  diagram,
  children,
  defaultExpanded = true,
}) {
  const [expanded, setExpanded] = useState(defaultExpanded);
  return (
    <section className="ol-structure">
      <button type="button" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
        {title}
        {expanded ? <ChevronDownIcon /> : <ChevronRightIcon />}
      </button>
      {summary && <div>{summary}</div>}
      {expanded && (
        <div className="ol-group">
          {diagram}
          <div className="ol-list">{children}</div>
        </div>
      )}
    </section>
  );
}

const icons = {
  person: UserIcon,
  file: DocumentTextIcon,
  folder: FolderIcon,
};
function Branch({ item, selectedId, onSelect }) {
  const [expanded, setExpanded] = useState(item.expanded ?? true);
  const hasChildren = !!item.children?.length;
  return (
    <li>
      <TreeRow
        state={item.id === selectedId ? "selected" : "default"}
        expanded={expanded}
        onToggle={hasChildren ? () => setExpanded(!expanded) : undefined}
        icon={item.icon ?? icons[item.type] ?? FolderIcon}
        aria-current={item.id === selectedId ? "true" : undefined}
        onClick={() => onSelect(item)}
      >
        {item.name}
      </TreeRow>
      {hasChildren && expanded && (
        <ul>
          {item.children.map((child) => (
            <Branch
              key={child.id}
              item={child}
              selectedId={selectedId}
              onSelect={onSelect}
            />
          ))}
        </ul>
      )}
    </li>
  );
}
/** Cada ocorrência deve ter id próprio, mesmo quando os nomes coincidem. */
export function Tree({ items = [], selectedId, onSelect }) {
  const [localSelection, setLocalSelection] = useState(null);
  return (
    <ul className="ol-tree">
      {items.map((item) => (
        <Branch
          key={item.id}
          item={item}
          selectedId={selectedId === undefined ? localSelection : selectedId}
          onSelect={(x) => {
            setLocalSelection(x.id);
            onSelect?.(x);
          }}
        />
      ))}
    </ul>
  );
}
export function Column({ title, children, selection, actions, onDuplicate }) {
  return (
    <section className="ol-column" aria-label={title}>
      <header>
        {selection}
        <strong>{title}</strong>
        {actions}
        {onDuplicate && (
          <ActionButton
            label="Duplicar coluna"
            variant="quiet"
            icon={DocumentDuplicateIcon}
            onClick={onDuplicate}
          />
        )}
      </header>
      {children}
    </section>
  );
}

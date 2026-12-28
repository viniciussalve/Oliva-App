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
export function Acao({
  children,
  label,
  icon: Icon,
  estilo = "secundaria",
  ...props
}) {
  return (
    <button
      type="button"
      ref={smoothCorners}
      className={"ol-acao " + estilo}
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
export function Tipo({ children, tom = "oliva", opcoes = [], onChange }) {
  return (
    <span ref={smoothCorners} className={"ol-tipo " + tom}>
      {children}
      {opcoes.length > 0 && (
        <>
          <ChevronDownIcon aria-hidden="true" />
          <select
            aria-label="Tipo"
            value={children}
            onChange={(e) => onChange?.(e.target.value)}
          >
            {opcoes.map((o) => (
              <option key={o}>{o}</option>
            ))}
          </select>
        </>
      )}
    </span>
  );
}

/** A expansão é independente da seleção. O conteúdo aceita qualquer nó React. */
export function Linha({
  children,
  estado = "padrao",
  icon: Icon,
  aberta,
  onExpandir,
  destino = false,
  rowProps,
  after,
  onClick,
  ...props
}) {
  const Tag = onClick ? "button" : "div";
  return (
    <div className={"ol-linha " + estado} {...rowProps}>
      {onExpandir && (
        <Acao
          estilo="discreta"
          icon={aberta ? ChevronDownIcon : ChevronRightIcon}
          label={
            (aberta ? "Recolher " : "Expandir ") +
            (typeof children === "string" ? children : "ramo")
          }
          aria-expanded={aberta}
          onClick={onExpandir}
        />
      )}
      <Tag
        className="ol-centro"
        {...(onClick ? { type: "button", onClick } : {})}
        {...props}
      >
        {Icon && <Icon aria-hidden="true" />}
        <span>{children}</span>
        {destino && <ChevronRightIcon className="ol-seta" aria-hidden="true" />}
      </Tag>
      {after}
    </div>
  );
}

export function Tarefa({
  children,
  concluida,
  padrao = false,
  onChange,
  disabled = false,
}) {
  const [local, setLocal] = useState(padrao);
  return (
    <label className="ol-tarefa">
      <input
        type="checkbox"
        disabled={disabled}
        checked={concluida ?? local}
        onChange={(e) => {
          setLocal(e.target.checked);
          onChange?.(e.target.checked);
        }}
      />
      <span className="ol-caixa">
        <CheckIcon aria-hidden="true" />
      </span>
      <span>{children}</span>
    </label>
  );
}

const formatos = [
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
/** Barra visual controlada pelo consumidor. onAcao recebe o nome do comando. */
export function Barra({ ativos = [], onAcao, children }) {
  return (
    <div
      ref={smoothCorners}
      className="ol-barra"
      role="group"
      aria-label="Formatação"
    >
      {children ??
        formatos.map((grupo, i) => (
          <div key={i}>
            {grupo.map(([nome, Icon]) => (
              <Acao
                key={nome}
                icon={Icon}
                label={nome}
                estilo={ativos.includes(nome) ? "ativa" : "discreta"}
                aria-pressed={ativos.includes(nome)}
                onClick={() => onAcao?.(nome)}
              >
                {!Icon && <span className="ol-cor" />}
              </Acao>
            ))}
          </div>
        ))}
    </div>
  );
}

export function Notas({ children, subtitulo, tarefas, link }) {
  return (
    <div className="ol-notas">
      {children && <div className="ol-paragrafo">{children}</div>}
      {tarefas && (
        <div className="ol-tarefas">
          {subtitulo && <strong>{subtitulo}</strong>}
          {tarefas}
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
export function Estrutura({
  titulo = "Estrutura",
  resumo,
  diagrama,
  children,
  expandida = true,
}) {
  const [aberta, set] = useState(expandida);
  return (
    <section className="ol-estrutura">
      <button type="button" aria-expanded={aberta} onClick={() => set(!aberta)}>
        {titulo}
        {aberta ? <ChevronDownIcon /> : <ChevronRightIcon />}
      </button>
      {resumo && <div>{resumo}</div>}
      {aberta && (
        <div className="ol-grupo">
          {diagrama}
          <div className="ol-lista">{children}</div>
        </div>
      )}
    </section>
  );
}

const icones = {
  pessoa: UserIcon,
  arquivo: DocumentTextIcon,
  pasta: FolderIcon,
};
function Ramo({ item, selecionado, onSelect }) {
  const [aberto, set] = useState(item.aberto ?? true);
  const ramo = !!item.filhos?.length;
  return (
    <li>
      <Linha
        estado={item.id === selecionado ? "selecionada" : "padrao"}
        aberta={aberto}
        onExpandir={ramo ? () => set(!aberto) : undefined}
        icon={item.icon ?? icones[item.tipo] ?? FolderIcon}
        aria-current={item.id === selecionado ? "true" : undefined}
        onClick={() => onSelect(item)}
      >
        {item.nome}
      </Linha>
      {ramo && aberto && (
        <ul>
          {item.filhos.map((f) => (
            <Ramo
              key={f.id}
              item={f}
              selecionado={selecionado}
              onSelect={onSelect}
            />
          ))}
        </ul>
      )}
    </li>
  );
}
/** Cada ocorrência deve ter id próprio, mesmo quando os nomes coincidem. */
export function Arvore({ itens = [], selecionado, onSelect }) {
  const [local, set] = useState(null);
  return (
    <ul className="ol-arvore">
      {itens.map((item) => (
        <Ramo
          key={item.id}
          item={item}
          selecionado={selecionado === undefined ? local : selecionado}
          onSelect={(x) => {
            set(x.id);
            onSelect?.(x);
          }}
        />
      ))}
    </ul>
  );
}
export function Coluna({ titulo, children, selecao, acoes, onDuplicar }) {
  return (
    <section className="ol-coluna" aria-label={titulo}>
      <header>
        {selecao}
        <strong>{titulo}</strong>
        {acoes}
        {onDuplicar && (
          <Acao
            label="Duplicar coluna"
            estilo="discreta"
            icon={DocumentDuplicateIcon}
            onClick={onDuplicar}
          />
        )}
      </header>
      {children}
    </section>
  );
}

import React from "react";
import {
  PlusIcon,
  SquaresPlusIcon,
  PencilSquareIcon,
  TrashIcon,
  RectangleStackIcon,
  LightBulbIcon,
  CalendarDaysIcon,
  MagnifyingGlassIcon,
  FolderIcon,
  QueueListIcon,
  ViewColumnsIcon,
} from "@heroicons/react/24/outline";
import { IconButton } from "./ui";

export const builtInTemplates = [
  [
    "Projeto",
    ViewColumnsIcon,
    "🚀",
    [
      "Objetivo",
      "Escopo",
      ["Etapas", "A fazer", "Em andamento", "Concluído"],
      "Entregas",
    ],
  ],
  [
    "Pesquisa",
    MagnifyingGlassIcon,
    "🔍",
    ["Pergunta", "Hipóteses", "Fontes", "Evidências", "Síntese"],
  ],
  [
    "Conceito",
    LightBulbIcon,
    "💡",
    ["Definição", "Características", "Exemplos", "Relações"],
  ],
  ["Organização", FolderIcon, "📁", ["Propósito", "Áreas", "Pessoas", "Processos"]],
  [
    "Evento",
    CalendarDaysIcon,
    "🗓️",
    ["Proposta", "Participantes", "Programação", "Logística", "Registro"],
  ],
  [
    "Planejamento",
    QueueListIcon,
    "📋",
    ["Cenário atual", "Objetivos", "Prioridades", "Próximos passos", "Revisão"],
  ],
].map(([title, Icon, emoji, rows]) => ({
  title,
  Icon,
  emoji,
  items: rows.map(function make(row) {
    const [title, ...kids] = Array.isArray(row) ? row : [row];
    return { title, type: "item", items: kids.map(make) };
  }),
}));
function countItems(items) {
  let n = 0;
  for (const item of items) n += 1 + countItems(item.items || []);
  return n;
}
export function ColumnTemplates({ api }) {
  function row(t) {
    const Icon = t.Icon || RectangleStackIcon;
    const total = countItems(t.items);
    const count = total + (total === 1 ? " item" : " itens");
    return (
      <div key={t.id || t.title} className="model-box">
        <button
          className="model-option"
          aria-label={"Modelo " + t.title + ", " + count}
          onClick={() => api.applyTemplate(t)}
        >
          {t.emoji ? (
            <span className="model-emoji" aria-hidden="true">
              {t.emoji}
            </span>
          ) : (
            <Icon aria-hidden="true" />
          )}
          {" "}<span className="ellipsis">{t.title}</span>{" "}
          <small className="model-count" aria-hidden="true">
            {count}
          </small>
        </button>
        {t.id && (
          <>
            <IconButton
              label={"Renomear modelo " + t.title}
              icon={PencilSquareIcon}
              onClick={() =>
                api.dialog({ kind: "renameTemplate", template: t })
              }
            />
            <IconButton
              label={"Excluir modelo " + t.title}
              icon={TrashIcon}
              onClick={() =>
                api.dialog({ kind: "deleteTemplate", template: t })
              }
            />
          </>
        )}
      </div>
    );
  }
  return (
    <div className="templates">
      <div className="model-mark" aria-hidden="true">
        <SquaresPlusIcon />
      </div>
      <h3>Como começar?</h3>
      <button className="model-option blank" onClick={api.nova}>
        <PlusIcon />
        Começar em branco
      </button>
      {api.templates.length > 0 && (
        <>
          <h4>Meus modelos</h4>
          {api.templates.map(row)}
        </>
      )}
      <h4>Modelos</h4>
      {builtInTemplates.map(row)}
    </div>
  );
}

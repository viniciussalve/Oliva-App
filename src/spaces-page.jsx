import React, { useState, useRef, useEffect, useLayoutEffect } from "react";
import {
  PlusIcon,
  EllipsisHorizontalIcon,
  MagnifyingGlassIcon,
  ArrowDownTrayIcon,
  PencilSquareIcon,
  DocumentDuplicateIcon,
  TrashIcon,
  XMarkIcon,
  ArrowLeftIcon,
  ChevronLeftIcon,
  AcademicCapIcon,
} from "@heroicons/react/24/outline";
import { fold } from "./model";
import { Onboarding } from "./onboarding";
import { ActionMenu, Choice, FolderArt, Sheet } from "./ui";
import { createSpace, openSpace, listSpaces, manage } from "./spaces";
import "./spaces.css";

function ago(time) {
  if (!time) return "";
  const minutes = Math.floor((Date.now() - time) / 60000);
  if (minutes < 1) return "Editado agora";
  const fmt = new Intl.RelativeTimeFormat("pt-BR", { numeric: "auto" });
  const [unit, size] =
    minutes < 60
      ? ["minute", 1]
      : minutes < 1440
        ? ["hour", 60]
        : minutes < 43200
          ? ["day", 1440]
          : minutes < 525600
            ? ["month", 43200]
            : ["year", 525600];
  return "Editado " + fmt.format(-Math.floor(minutes / size), unit);
}

function Folder({ row, mobile, editing, onSave, cancel, showMenu, open, active }) {
  const input = useRef(null);
  useLayoutEffect(() => {
    if (editing) {
      input.current.focus();
      input.current.select();
      input.current.scrollIntoView({ block: "nearest" });
    }
  }, [editing]);
  return (
    <article className={"space-folder" + (active ? " menu-open" : "")}>
      <FolderArt leaves={row.leaves} />
      {editing ? (
        <form
          className="folder-edit"
          onSubmit={(e) => {
            e.preventDefault();
            const name = input.current.value.trim();
            if (name) onSave(name);
          }}
        >
          <input
            ref={input}
            aria-label="Nome do espaço"
            defaultValue={row.name}
            maxLength={120}
            required
            pattern=".*\S.*"
            onKeyDown={(e) => {
              if (e.key === "Escape") cancel();
            }}
          />
          <div>
            <button type="button" onClick={cancel}>
              Cancelar
            </button>
            <button type="submit">{row.id ? "Salvar" : "Criar"}</button>
          </div>
        </form>
      ) : (
        <>
          <button
            className="folder-open"
            aria-describedby={row.edited ? "edited-" + row.id : undefined}
            title={row.edited ? row.name + "\n" + new Date(row.edited).toLocaleString("pt-BR") : row.name}
            onClick={open}
          >
            <strong title={row.name}>{row.name}</strong>
          </button>
          {row.edited && (
            <time id={"edited-" + row.id} dateTime={new Date(row.edited).toISOString()}>
              {ago(row.edited)}
            </time>
          )}
          <button
            className="folder-more"
            aria-label={"Opções de " + row.name}
            aria-haspopup={mobile ? "dialog" : "menu"}
            aria-expanded={mobile ? undefined : active}
            onClick={showMenu}
          >
            <EllipsisHorizontalIcon />
          </button>
        </>
      )}
    </article>
  );
}

export function SpacesPage({ initial, onOpen, back, forget, onGuided, mobile }) {
  const menuRole = mobile ? undefined : "menuitem";
  const [rows, setRows] = useState(initial),
    [query, search] = useState(""),
    [guide, setGuide] = useState(false),
    [edit, setEdit] = useState(null),
    [menu, setMenu] = useState(null),
    [remove, setRemove] = useState(null),
    [error, fail] = useState(""),
    [busy, setBusy] = useState(false);
  const input = useRef(),
    running = useRef(false);
  const [, tick] = useState(0);
  useEffect(() => {
    document.title = "Espaços · Oliva";
    const off = window.olivaDesktop?.subscribe(
      () => {},
      () => {
        throw Error("Abra um espaço no Oliva para usar a IA.");
      },
    );
    window.olivaDesktop
      ?.list()
      .catch(() => fail("Não foi possível conectar o agente local."));
    const timer = setInterval(() => tick((x) => x + 1), 60000);
    return () => {
      off?.();
      clearInterval(timer);
    };
  }, []);
  useEffect(() => {
    function key(e) {
      if (guide) return;
      if (
        (e.ctrlKey || e.metaKey) &&
        e.key.toLowerCase() === "k" &&
        !remove &&
        !edit
      ) {
        e.preventDefault();
        input.current?.focus();
        input.current?.select();
      }
      if (e.key === "Escape" && !menu && !remove && !edit && query) search("");
    }
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("keydown", key);
    };
  }, [edit, remove, menu, query, guide]);
  async function run(fn) {
    if (running.current) return;
    running.current = true;
    setBusy(true);
    fail("");
    setMenu(null);
    setRemove(null);
    try {
      await fn();
    } catch (e) {
      fail(e.message || "Não foi possível salvar. Tente novamente.");
      try {
        setRows(await listSpaces());
      } catch {}
    } finally {
      setBusy(false);
      running.current = false;
    }
  }
  function change(row, action, name) {
    run(async () => {
      const id = await manage(row, action, name);
      if (action === "export") return;
      if (action !== "duplicate") forget(row.id);
      setRows(await listSpaces());
      setEdit(null);
      if (action !== "delete") {
        search("");
        requestAnimationFrame(() =>
          document
            .getElementById("folder-" + id)
            ?.querySelector("button")
            ?.focus(),
        );
      }
    });
  }
  const results = rows.filter((r) => fold(r.name).includes(fold(query.trim())));
  if (edit && !edit.id) results.unshift(edit);
  const previous = rows.find((r) => r.id === back);
  const open = (row) => run(async () => onOpen(await openSpace(row)));
  const lookup = (
    <div className="space-search" role="search">
      <MagnifyingGlassIcon />
      <input
        ref={input}
        placeholder="Buscar espaços"
        aria-label="Buscar espaços"
        disabled={!!edit || busy}
        value={query}
        onChange={(e) => search(e.target.value)}
      />
      {query ? (
        <button
          aria-label="Limpar busca"
          onClick={() => {
            search("");
            input.current.focus();
          }}
        >
          <XMarkIcon />
        </button>
      ) : (
        !mobile && <kbd>Ctrl K</kbd>
      )}
    </div>
  );
  const header = (
    <header className="space-header" inert={busy}>
      {previous && (
        <button
          className="space-back"
          aria-label={"Voltar para " + previous.name}
          title={previous.name}
          disabled={!!edit}
          onClick={() => open(previous)}
        >
          {mobile ? <ChevronLeftIcon /> : <ArrowLeftIcon />}
        </button>
      )}
      <h1>Espaços</h1>
      <button
        className="space-guide"
        aria-haspopup="dialog"
        disabled={!!edit}
        onClick={() => setGuide(true)}
      >
        <AcademicCapIcon aria-hidden="true" />
        Guia do Oliva
      </button>
      {!mobile && lookup}
    </header>
  );
  const create = !edit && (
    <button
      className="return-models"
      aria-label="Novo espaço"
      title="Novo espaço"
      disabled={busy}
      onClick={() => {
        search("");
        fail("");
        setEdit({ id: "", name: "Novo espaço", leaves: [] });
      }}
    >
      <PlusIcon />
    </button>
  );
  return (
    <div className={"oliva app spaces-view " + (mobile ? "mobile" : "desktop")} data-status={busy ? "Salvando" : "Salvo"}>
      {busy && <div className="space-loading" role="status">Atualizando espaços…</div>}
      {mobile && header}
      <div className="space-scroll" inert={busy}>
        <div className="space-shell">
          {!mobile && header}
        {error && <p role="alert">{error}</p>}
        <div className="space-grid">
          {results.map((row) => (
            <div
              id={"folder-" + row.id}
              key={row.id}
              inert={!!edit && edit.id !== row.id}
            >
              <Folder
                mobile={mobile}
                row={row}
                active={menu?.row.id === row.id}
                editing={edit?.id === row.id}
                cancel={() => setEdit(null)}
                onSave={(name) =>
                  row.id
                    ? change(row, "rename", name)
                    : run(async () => onOpen(await createSpace(name)))
                }
                open={() => open(row)}
                showMenu={(e) => {
                  const trigger = e.currentTarget;
                  setMenu(
                    menu?.row.id === row.id
                      ? null
                      : {
                          row,
                          anchor: {
                            trigger,
                            rect: trigger.getBoundingClientRect(),
                          },
                        },
                  );
                }}
              />
            </div>
          ))}
        </div>
        {!results.length && (
          <div className="space-empty">
            {query ? (
              <>
                <h2>Nenhum espaço encontrado</h2>
                <button onClick={() => search("")}>Limpar busca</button>
              </>
            ) : (
              <>
                <h2>Seu primeiro espaço</h2>
                <p>Use o + para criar um espaço.</p>
              </>
            )}
          </div>
        )}
        </div>
      </div>
      {mobile ? (
        !edit && <div className="space-controls" inert={busy}>{lookup}{create}</div>
      ) : create}
      {guide && (
        <Onboarding mobile={mobile} close={() => setGuide(false)} create={onGuided} />
      )}
      {menu && (
        <ActionMenu
          title={menu.row.name}
          anchor={mobile ? undefined : menu.anchor}
          close={() => setMenu(null)}
        >
          <Choice
            role={menuRole}
            icon={PencilSquareIcon}
            action={() => {
              setEdit(menu.row);
              setMenu(null);
            }}
          >
            Renomear
          </Choice>
          <Choice
            role={menuRole}
            icon={DocumentDuplicateIcon}
            action={() => change(menu.row, "duplicate")}
          >
            Duplicar
          </Choice>
          <Choice
            role={menuRole}
            icon={ArrowDownTrayIcon}
            action={() => change(menu.row, "export")}
          >
            Exportar
          </Choice>
          <hr />
          <Choice
            role={menuRole}
            danger
            icon={TrashIcon}
            action={() => {
              setRemove(menu.row);
              setMenu(null);
            }}
          >
            Excluir
          </Choice>
        </ActionMenu>
      )}
      {remove && (
        <Sheet title="Excluir espaço?" close={() => setRemove(null)}>
          <p style={{ overflowWrap: "anywhere" }}>
            O espaço “{remove.name}” e todas as suas colunas e notas serão
            excluídos. Esta ação não pode ser desfeita.
          </p>
          <Choice action={() => setRemove(null)}>Cancelar</Choice>
          <Choice
            danger
            icon={TrashIcon}
            action={() => change(remove, "delete")}
          >
            Excluir espaço
          </Choice>
        </Sheet>
      )}
    </div>
  );
}

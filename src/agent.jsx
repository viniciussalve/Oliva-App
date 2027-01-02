import React, { useEffect, useLayoutEffect, useState, useRef } from "react";
import {
  SparklesIcon,
  PlusIcon,
  MinusIcon,
  PencilIcon,
  ArrowsRightLeftIcon,
  XMarkIcon,
  CheckIcon,
  ClipboardDocumentIcon,
  LockClosedIcon,
  ChevronRightIcon,
  ComputerDesktopIcon,
  ShieldCheckIcon,
  ArrowPathIcon,
} from "@heroicons/react/24/outline";
import { IconButton, Symbol as ItemSymbol } from "./ui";
import { column, walk } from "./model";
import { snapshot, propose, reviewChildren, organizeItems, queryColumn } from "./agent-draft";
import "./agent.css";

const desktop = window.olivaDesktop;
export function useAgent({
  book,
  catalog,
  target,
  blocked,
  notify,
  prepare,
  apply,
}) {
  const [clients, list] = useState([]),
    [job, render] = useState(null),
    [error, fail] = useState("");
  const active = useRef(null),
    handler = useRef(null);
  function update(next) {
    active.current = next;
    render(next);
  }
  function stop(message) {
    update(null);
    notify(message);
  }
  function matches(b) {
    const j = active.current;
    if (!j) return true;
    const c = b.cols.find((x) => x.id === j.base.id);
    return (
      (j.fresh ? !c : JSON.stringify(c) === j.version) &&
      j.types.every((t) =>
        b.types.some((k) => k.id === t.id && k.title === t.title),
      )
    );
  }
  function locked(id) {
    return !!id && active.current?.base.id === id;
  }
  function accept() {
    if (!job?.proposal || job !== active.current) return;
    if (!matches(book))
      return stop("A coluna mudou. Solicite uma nova proposta.");
    update(null);
    apply(job.proposal.column, job.fresh);
  }
  function request(task) {
    const { session, name, action, mode, view, ops, clientId } = task;
    const j = active.current;
    if (action === "start") {
      if (j) throw Error("Há uma tarefa ou revisão pendente no Oliva.");
      if (blocked || document.querySelector(".is-moving"))
        throw Error(
          "Conclua a edição ou feche a janela ativa no Oliva antes de iniciar.",
        );
      const existing =
        mode === "new" ? null : book.cols.find((c) => c.id === target);
      if (mode === "focused" && !existing)
        throw Error("Selecione uma coluna no Oliva antes de consultar.");
      const base = existing || column("Nova coluna");
      const data = snapshot(base, catalog, view);
      if (JSON.stringify(data).length > 4000000)
        throw Error("Coluna muito grande para esta conexão.");
      update({
        session,
        name,
        clientId,
        base,
        fresh: !existing,
        version: JSON.stringify(base),
        types: book.types,
      });
      prepare(base.id, !existing);
      return data;
    }
    if (action === "disconnect") {
      if (j?.session === session && !j.proposal)
        stop("Agente desconectado. Rascunho descartado.");
      return {};
    }
    if (!j || j.session !== session || j.proposal)
      throw Error("Nenhuma tarefa ativa nesta conexão.");
    if (action === "cancel") {
      stop("Tarefa cancelada.");
      return { cancelled: true };
    }
    if (["list_items", "search", "read_item"].includes(action))
      return queryColumn(j.base, task);
    if (!["propose", "organize"].includes(action) || !matches(book))
      throw Error("Destino inválido ou desatualizado.");
    const proposal = propose(j.base, catalog, action === "organize" ? organizeItems(j.base, task) : ops);
    if (!proposal.changes.length)
      throw Error(
        "Não há mudanças para revisar. Ajuste a proposta ou use cancel.",
      );
    update({ ...j, proposal });
    notify("Proposta pronta para revisão em “" + proposal.column.title + "”.");
    return { status: "pending_user_review", changes: proposal.changes.length };
  }
  useLayoutEffect(() => {
    handler.current = request;
  });
  useEffect(() => {
    if (!desktop) return;
    const off = desktop.subscribe(list, (task) => handler.current(task));
    desktop
      .list()
      .then(list)
      .catch(() => fail("Não foi possível iniciar o conector."));
    return off;
  }, []);
  useEffect(() => {
    if (!job || job.proposal) return;
    const timer = setTimeout(() => {
      if (active.current === job)
        stop("Tempo esgotado. A coluna foi liberada.");
    }, 600000);
    return () => clearTimeout(timer);
  }, [job]);
  return {
    job,
    clients,
    targetTitle: book.cols.find((col) => col.id === target)?.title,
    error,
    locked,
    matches,
    accept,
    busy: () => !!active.current,
    stop: () =>
      stop(job?.proposal ? "Proposta rejeitada." : "Tarefa cancelada."),
  };
}
export function AgentButton({ agent, onClick, buttonRef, mobile }) {
  const connected = agent.clients.some((c) => c.connected);
  return (
    <button
      ref={buttonRef}
      type="button"
      className={mobile ? "ai-trigger" : "return-models ai-trigger"}
      title={connected ? "IA conectada" : "Conectar IA"}
      aria-label="Conectar IA"
      aria-haspopup="dialog"
      data-live={connected || undefined}
      onClick={onClick}
    >
      <SparklesIcon />
      {mobile && <span>IA</span>}
    </button>
  );
}
export function AgentGuide({ panel, agent, close, saveAlert }) {
  const [name, setName] = useState(""),
    [config, setConfig] = useState(null),
    [format, setFormat] = useState("JSON"),
    [message, setMessage] = useState(""),
    [confirm, setConfirm] = useState("");
  const code = useRef();
  const [adding, setAdding] = useState(false);
  const [http, setHttp] = useState(false);
  const [pending, setPending] = useState(false);
  const [marketplace, setMarketplace] = useState("");
  const [catalogError, setCatalogError] = useState(false);
  const [chatExisting, setChatExisting] = useState(false);
  const [cursorExisting, setCursorExisting] = useState(false);
  const hasApps = agent.clients.length > 0;
  const listing = hasApps && !adding && !config;
  const assisted = !!(
    desktop?.connectCodex ||
    desktop?.connectChatGPT ||
    desktop?.connectCursor
  );
  const codex = agent.clients.find((c) => c.codex);
  const cursor = agent.clients.find((c) => c.cursor);
  const chatgpt = agent.clients.find((c) => c.chatgpt);
  const canChat =
    desktop?.connectChatGPT &&
    !agent.clients.some(
      (c) => c.chatgpt || c.name.toLowerCase() === "chatgpt desktop",
    );
  const canCursor =
    desktop?.connectCursor &&
    !agent.clients.some(
      (c) => c.cursor || c.name.toLowerCase() === "cursor",
    );
  const canConnect =
    desktop?.connectCodex &&
    !agent.clients.some((c) => c.name.toLowerCase() === "codex");
  async function connectChatGPT(prepare = true, replace = false) {
    if (pending) return;
    setPending("chatgpt");
    setMessage("");
    setChatExisting(false);
    try {
      if (prepare && desktop.prepareChatGPT) {
        const result = await desktop.prepareChatGPT();
        if (result.error) {
          setCatalogError(true);
          const messages = {
            catalog:
              "O catálogo pessoal está inválido. Confira marketplace.json e tente novamente.",
            conflict:
              "Já existe uma entrada ou pasta diferente para o Oliva. Confira o catálogo pessoal antes de continuar.",
          };
          setMessage(
            messages[result.error] ||
              "Não foi possível salvar o plugin. Confira as permissões da pasta pessoal.",
          );
          return;
        }
        setCatalogError(false);
        setMarketplace(result.label);
        if (chatgpt && !replace) return;
      }
      const { error } = await desktop.connectChatGPT(
        replace ? { replace: true } : undefined,
      );
      if (error) {
        if (error === "existing") setChatExisting(true);
        setMessage(
          error === "existing"
            ? "Já existe uma chave local do ChatGPT. Você pode substituí-la diretamente abaixo."
            : error === "busy"
              ? "Autorização em andamento."
              : "O Windows não conseguiu salvar a chave protegida. Tente novamente.",
        );
      } else if (replace) {
        setMessage("Chave do ChatGPT substituída com sucesso.");
      }
    } catch {
      setMessage("Não foi possível autorizar o ChatGPT. Tente novamente.");
    } finally {
      setPending(false);
    }
  }
  async function connectCursor(replace = false) {
    if (pending) return;
    setPending("cursor");
    setMessage("");
    setCursorExisting(false);
    try {
      const result = await desktop.connectCursor(
        replace ? { replace: true } : undefined,
      );
      if (result.error) {
        if (result.error === "existing") setCursorExisting(true);
        const messages = {
          existing:
            "Já existe uma entrada oliva em ~/.cursor/mcp.json. Você pode substituí-la abaixo sem afetar outros servidores.",
          config:
            "O arquivo ~/.cursor/mcp.json está inválido. Corrija o JSON ou use a configuração manual.",
          storage:
            "Não foi possível salvar a credencial protegida do Cursor. Use a configuração manual.",
          busy: "A configuração do Cursor já está em andamento.",
        };
        setMessage(
          messages[result.error] ||
            "Não foi possível configurar o Cursor. Tente novamente.",
        );
      } else {
        setMessage(
          replace
            ? "Entrada do Oliva atualizada em ~/.cursor/mcp.json. Recarregue o MCP no Cursor."
            : "Oliva adicionado a ~/.cursor/mcp.json. Recarregue o MCP no Cursor.",
        );
      }
    } catch {
      setMessage("Não foi possível configurar o Cursor. Tente novamente.");
    } finally {
      setPending(false);
    }
  }
  async function connectCodex() {
    if (pending) return;
    setPending("codex");
    setMessage("");
    try {
      const result = await desktop.connectCodex();
      if (result.error) {
        const messages = {
          missing:
            "CLI do Codex não encontrada. Instale a CLI e reabra o Oliva ou use a configuração manual.",
          existing:
            "Já existe uma conexão Codex ou uma entrada oliva. Confira os servidores MCP no Codex antes de tentar novamente.",
          storage:
            "O Windows não conseguiu proteger a credencial. Use a configuração manual.",
          busy: "O cadastro já está em andamento.",
        };
        setMessage(
          messages[result.error] ||
            "Confira as permissões e a configuração do Codex e tente novamente.",
        );
      }
    } catch {
      setMessage(
        "Não foi possível cadastrar o Oliva no Codex. Tente novamente.",
      );
    } finally {
      setPending(false);
    }
  }
  const { id, ...settings } = config || {};
  const json = JSON.stringify({ mcpServers: { oliva: settings } }, null, 2);
  const httpJson =
    config?.url &&
    JSON.stringify(
      {
        mcpServers: {
          oliva: {
            url: config.url,
            headers: { Authorization: "Bearer " + config.token },
          },
        },
      },
      null,
      2,
    );
  const toml =
    config &&
    !config.url &&
    [
      "[mcp_servers.oliva]",
      "command = " + JSON.stringify(config.command),
      "args = " + JSON.stringify(config.args),
      "",
      "[mcp_servers.oliva.env]",
      "OLIVA_TOKEN = " + JSON.stringify(config.env.OLIVA_TOKEN),
    ].join("\n");
  const text = format === "JSON" ? json : toml;
  async function create(e) {
    e.preventDefault();
    if (pending) return;
    setPending(true);
    setMessage("");
    try {
      setConfig(
        await (http
          ? desktop.createHttp(name.trim())
          : desktop.create(name.trim())),
      );
      setAdding(false);
      setFormat(/codex/i.test(name) ? "TOML" : "JSON");
      setName("");
    } catch {
      setMessage(
        http
          ? "Não foi possível abrir a URL local. Reabra o Oliva ou use a conexão por comando."
          : "Use um nome diferente para cada aplicativo.",
      );
    } finally {
      setPending(false);
    }
  }
  async function copyField(button, value, label) {
    try {
      await navigator.clipboard.writeText(value);
      setMessage(label + " copiado.");
    } catch {
      const input = button.previousElementSibling;
      input.focus();
      input.select();
      setMessage("Use Ctrl+C para copiar.");
    }
  }
  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setMessage("Configuração copiada.");
    } catch {
      code.current.select();
      setMessage("Use Ctrl+C para copiar.");
    }
  }
  return (
    <aside
      className="detail template-drawer ai-guide"
      ref={panel}
      role="dialog"
      aria-modal="true"
      tabIndex={-1}
      aria-label="Conectar IA"
    >
      <header className="path">
        <h2>Conectar IA</h2>
        <IconButton icon={XMarkIcon} label="Fechar painel" onClick={close} />
      </header>
      {saveAlert}
      <div className="details-scroll">
        {!desktop ? (
          <>
            <h3>Use o Oliva para Windows</h3>
            <p>
              O conector MCP faz parte do aplicativo instalado. Exporte seu
              backup em Meu espaço e importe o arquivo no aplicativo.
            </p>
          </>
        ) : (
          <>
            {listing && (
              <>
                <h3>
                  Aplicativos autorizados
                  <button
                    type="button"
                    title="Verificar conexão"
                    aria-label="Verificar conexão"
                    onClick={async () => {
                      try {
                        const report = desktop.diagnose
                          ? await desktop.diagnose()
                          : { clients: await desktop.list(), pipeReady: true };
                        const live = (report.clients || []).filter(
                          (c) => c.connected || c.recent,
                        );
                        if (live.length) {
                          setMessage(
                            "Conexão ativa ou recente com " +
                              live.map((c) => c.name).join(", ") +
                              (report.httpUrl ? " · URL local ativa." : "."),
                          );
                        } else if (report.httpError) {
                          setMessage(
                            "A URL local encontrou erro (" +
                              report.httpError +
                              "). Reabra o Oliva ou use conexão por comando.",
                          );
                        } else {
                          setMessage(
                            "Conector pronto, nenhum cliente conectado. Recarregue o MCP no cliente (Cursor, Intent ou ChatGPT) com o Oliva aberto.",
                          );
                        }
                      } catch {
                        setMessage("Conector indisponível. Reabra o Oliva.");
                      }
                    }}
                  >
                    <ArrowPathIcon />
                  </button>
                </h3>
                {agent.clients.map((c) => (
                  <div className="ai-client" key={c.id}>
                    <ComputerDesktopIcon />
                    <div>
                      <strong title={c.name}>{c.name}</strong>
                      <p
                        aria-live="polite"
                        data-online={c.connected || c.recent || undefined}
                      >
                        {c.http
                          ? !c.url
                            ? "URL indisponível"
                            : c.recent
                              ? "URL · acesso recente"
                              : "URL local ativa"
                          : c.connected
                            ? "Conectado"
                            : c.chatgpt
                              ? "Aguardando ChatGPT"
                              : c.cursor
                                ? "Aguardando Cursor"
                                : c.codex
                                  ? "Aguardando Codex"
                                  : "Autorizado"}
                      </p>
                    </div>
                    {confirm === c.id ? (
                      <>
                        <button onClick={() => setConfirm("")}>Voltar</button>
                        <button
                          className="ai-danger"
                          disabled={pending}
                          onClick={async () => {
                            setPending(true);
                            try {
                              const removed = await desktop.revoke(c.id);
                              if (c.chatgpt) setMarketplace("");
                              if (id === c.id) setConfig(null);
                              setConfirm("");
                              setMessage(
                                removed === false
                                  ? c.chatgpt
                                    ? "Acesso revogado. A chave local mudou ou não pôde ser removida."
                                    : c.cursor
                                      ? "Acesso revogado. Confira a entrada oliva em ~/.cursor/mcp.json e remova manualmente se necessário."
                                      : "Acesso revogado. Confira a entrada oliva no Codex e remova a configuração antiga."
                                  : "Acesso revogado.",
                              );
                            } catch {
                              setMessage("Não foi possível revogar o acesso.");
                            } finally {
                              setPending(false);
                            }
                          }}
                        >
                          Confirmar
                        </button>
                      </>
                    ) : (
                      <button
                        disabled={pending}
                        onClick={() => {
                          setConfirm(c.id);
                          setMessage("");
                        }}
                      >
                        Revogar
                      </button>
                    )}
                  </div>
                ))}
                {confirm ? (
                  <p>
                    Revogar desconecta o aplicativo e descarta o rascunho em
                    andamento. Propostas já entregues continuam disponíveis para
                    revisão.
                    {agent.clients.find((c) => c.id === confirm)?.codex &&
                      " O Oliva também tentará remover a entrada que criou no Codex."}
                    {agent.clients.find((c) => c.id === confirm)?.cursor &&
                      " O Oliva também removerá a entrada que criou em ~/.cursor/mcp.json."}
                    {chatgpt?.id === confirm &&
                      " O Oliva removerá a chave que criou. O plugin e o catálogo serão preservados."}
                  </p>
                ) : chatgpt ? (
                  <>
                    <p role="status">
                      {chatgpt.connected ? (
                        "Selecione uma coluna e peça ao ChatGPT para listar os itens do Oliva."
                      ) : marketplace ? (
                        <>
                          Reabra o ChatGPT Desktop. No diretório de plugins,
                          escolha <b>{marketplace}</b> e clique em{" "}
                          <b>Instalar</b> no Oliva. Abra uma nova conversa local
                          com o plugin ativo.
                        </>
                      ) : (
                        "Mantenha o Oliva aberto. No ChatGPT Desktop, habilite o plugin Oliva em uma nova conversa local."
                      )}
                    </p>
                    {!chatgpt.connected &&
                      !marketplace &&
                      desktop.prepareChatGPT && (
                        <button
                          className="ai-add"
                          disabled={!!pending}
                          onClick={() => connectChatGPT()}
                        >
                          Adicionar plugin ao catálogo pessoal
                        </button>
                      )}
                  </>
                ) : (
                  cursor ? (
                    <p role="status">
                      {cursor.connected
                        ? "Cursor conectado. Selecione uma coluna e peça para consultar ou organizar no Oliva."
                        : "Mantenha o Oliva aberto. No Cursor, recarregue os servidores MCP em Settings → MCP."}
                    </p>
                  ) : (
                    codex && (
                      <p role="status">
                        {codex.connected
                          ? "Faça seu pedido no Codex. Revise as alterações no Oliva antes de aceitar."
                          : "Mantenha o Oliva aberto. Reabra o Codex e peça para usar o Oliva."}
                      </p>
                    )
                  )
                )}
              </>
            )}
            {!adding && !config && !confirm && (
              <>
                {(canConnect || canChat || canCursor) && (
                  <section className="ai-codex">
                    <h3>Autorizar neste computador</h3>
                    <p>
                      O aplicativo pode enviar títulos, tipos e notas da coluna
                      em foco ao provedor de IA. Anexos ficam de fora. O Windows
                      protege a chave no seu perfil.
                    </p>
                    {canCursor && (
                      <>
                        <button
                          className="ai-primary"
                          disabled={!!pending}
                          onClick={() => connectCursor(false)}
                        >
                          <ShieldCheckIcon />
                          {pending === "cursor"
                            ? "Configurando…"
                            : "Configurar Cursor"}
                        </button>
                        <p>
                          Adiciona o servidor oliva em ~/.cursor/mcp.json com
                          credencial protegida, preservando seus outros MCPs.
                        </p>
                        {cursorExisting && (
                          <button
                            className="ai-add"
                            disabled={!!pending}
                            onClick={() => connectCursor(true)}
                          >
                            Substituir entrada do Oliva no Cursor
                          </button>
                        )}
                      </>
                    )}
                    {canChat && (
                      <>
                        <button
                          className="ai-primary"
                          disabled={!!pending}
                          onClick={() => connectChatGPT()}
                        >
                          <ShieldCheckIcon />
                          {pending === "chatgpt"
                            ? "Configurando…"
                            : desktop.prepareChatGPT
                              ? "Configurar ChatGPT"
                              : "Autorizar ChatGPT"}
                        </button>
                        <p>
                          {desktop.prepareChatGPT
                            ? "Autoriza o acesso e adiciona o Oliva ao catálogo pessoal. Confirme a instalação no ChatGPT Desktop."
                            : "Requer o plugin Oliva no ChatGPT Desktop."}
                        </p>
                        {chatExisting && (
                          <button
                            className="ai-add"
                            disabled={!!pending}
                            onClick={() => connectChatGPT(false, true)}
                          >
                            Substituir chave existente do ChatGPT
                          </button>
                        )}
                        {catalogError && (
                          <button
                            disabled={!!pending}
                            onClick={() => connectChatGPT(false)}
                          >
                            Já tenho o plugin. Apenas autorizar
                          </button>
                        )}
                      </>
                    )}
                    {canConnect && (
                      <>
                        <button
                          className="ai-primary"
                          disabled={!!pending}
                          onClick={connectCodex}
                        >
                          <ShieldCheckIcon />
                          {pending === "codex"
                            ? "Configurando…"
                            : "Autorizar Codex"}
                        </button>
                        <p>
                          Adiciona o servidor oliva ao perfil do Codex local.
                        </p>
                      </>
                    )}
                  </section>
                )}
                {assisted && (
                  <p className="ai-target">
                    Destino atual:{" "}
                    <strong>{agent.targetTitle || "Nova coluna"}</strong>
                  </p>
                )}
                {(assisted || hasApps) && (
                  <button
                    className="ai-add"
                    disabled={pending}
                    onClick={() => {
                      setAdding(true);
                      setMessage("");
                    }}
                  >
                    <PlusIcon />
                    {assisted ? "Configuração manual" : "Autorizar aplicativo"}
                  </button>
                )}
              </>
            )}
            {(adding || config || (!assisted && !listing)) &&
              (!config ? (
                <form onSubmit={create}>
                  <h3>
                    Autorizar aplicativo
                    {(hasApps || assisted) && (
                      <button
                        type="button"
                        onClick={() => {
                          setAdding(false);
                          setName("");
                          setMessage("");
                        }}
                      >
                        Voltar
                      </button>
                    )}
                  </h3>
                  {desktop?.createHttp && (
                    <div
                      className="ai-formats"
                      role="group"
                      aria-label="Tipo de conexão"
                    >
                      <button
                        type="button"
                        disabled={pending}
                        aria-pressed={!http}
                        onClick={() => setHttp(false)}
                      >
                        Comando
                      </button>
                      <button
                        type="button"
                        disabled={pending}
                        aria-pressed={http}
                        onClick={() => setHttp(true)}
                      >
                        URL local
                      </button>
                    </div>
                  )}
                  {http && (
                    <p>
                      Para clientes com Streamable HTTP e token Bearer neste
                      computador. A URL fica ativa enquanto o Oliva estiver
                      aberto e houver uma autorização por URL.
                    </p>
                  )}
                  <div className="ai-presets" role="group" aria-label="Atalhos de cliente">
                    {[
                      ["Intent", true],
                      ["Cursor", false],
                    ].map(([preset, preferHttp]) => (
                      <button
                        key={preset}
                        type="button"
                        className="ai-preset"
                        disabled={pending}
                        aria-pressed={name.trim().toLowerCase() === preset.toLowerCase()}
                        onClick={() => {
                          setName(preset);
                          if (desktop?.createHttp) setHttp(preferHttp);
                        }}
                      >
                        {preset}
                      </button>
                    ))}
                  </div>
                  <label htmlFor="client-name">Nome do aplicativo</label>
                  <input
                    id="client-name"
                    autoFocus={adding}
                    value={name}
                    maxLength={48}
                    placeholder="Ex. Intent, Cursor ou Codex"
                    onChange={(e) => setName(e.target.value)}
                  />
                  <p>
                    O aplicativo poderá ler títulos, tipos e notas da coluna em
                    foco até você revogar o acesso. Imagens e arquivos ficam de
                    fora. O texto pode ser enviado ao provedor de IA.
                  </p>
                  <button
                    className="ai-primary"
                    disabled={
                      pending ||
                      !name.trim() ||
                      agent.clients.some(
                        (c) =>
                          c.name.toLowerCase() === name.trim().toLowerCase(),
                      )
                    }
                  >
                    <ShieldCheckIcon />
                    Gerar configuração
                  </button>
                </form>
              ) : (
                <div className="ai-settings">
                  <h3>
                    Configurar {agent.clients.find((c) => c.id === id)?.name}
                  </h3>
                  {config.url ? (
                    <>
                      <p>
                        Escolha Streamable HTTP no cliente e cole os dois
                        valores separadamente. Use apenas neste computador, com
                        o Oliva aberto.
                      </p>
                      {[
                        ["URL do servidor", config.url, "text", "Endereço"],
                        ["Token Bearer", config.token, "password", "Token"],
                      ].map(([label, value, type, notice]) => (
                        <div key={label} className="ai-url-field">
                          <label htmlFor={"mcp-" + type}>{label}</label>
                          <input
                            id={"mcp-" + type}
                            readOnly
                            type={type}
                            value={value}
                            autoComplete="off"
                            onFocus={(e) => e.target.select()}
                          />
                          <button
                            aria-label={"Copiar " + label}
                            title={"Copiar " + label}
                            onClick={(e) =>
                              copyField(e.currentTarget, value, notice)
                            }
                          >
                            <ClipboardDocumentIcon />
                          </button>
                        </div>
                      ))}
                      <p role="status">
                        {agent.clients.find((c) => c.id === id)?.recent
                          ? "Acesso autenticado."
                          : "Aguardando o primeiro acesso."}
                      </p>
                      {httpJson && (
                        <details className="ai-http-snippet">
                          <summary>
                            <ChevronRightIcon />
                            JSON pronto (Cursor / Intent)
                          </summary>
                          <p>
                            Adicione a entrada <b>oliva</b> em{" "}
                            <code>mcpServers</code> (funciona com{" "}
                            <code>127.0.0.1</code> ou <code>localhost</code> no
                            mesmo computador).
                          </p>
                          <button
                            type="button"
                            className="ai-add"
                            onClick={(e) =>
                              copyField(e.currentTarget, httpJson, "JSON MCP")
                            }
                          >
                            <ClipboardDocumentIcon />
                            Copiar JSON HTTP
                          </button>
                        </details>
                      )}
                    </>
                  ) : (
                    <>
                      <div className="ai-formats">
                        {["JSON", "TOML"].map((f) => (
                          <button
                            key={f}
                            aria-pressed={format === f}
                            onClick={() => {
                              setFormat(f);
                              setMessage("");
                            }}
                          >
                            {f === "TOML" ? "Codex · TOML" : f}
                          </button>
                        ))}
                      </div>
                      <p>
                        {format === "TOML"
                          ? "No Codex, abra config.toml e adicione o trecho abaixo."
                          : "Se o cliente usa mcpServers, adicione a entrada oliva à configuração JSON existente."}
                      </p>
                      <textarea
                        ref={code}
                        className="ai-code"
                        aria-label="Configuração MCP"
                        readOnly
                        spellCheck={false}
                        value={text}
                      />
                    </>
                  )}
                  <p>
                    Credencial exibida uma única vez. Copie apenas para a
                    configuração MCP do aplicativo autorizado. Nunca cole no
                    chat.
                  </p>
                  <div className="ai-actions">
                    <button
                      onClick={() => {
                        setConfig(null);
                        setHttp(false);
                        setMessage("");
                      }}
                    >
                      Concluir
                    </button>
                    {!config.url && (
                      <button className="ai-primary" onClick={copy}>
                        <ClipboardDocumentIcon />
                        Copiar
                      </button>
                    )}
                  </div>
                </div>
              ))}
            <div role="status">{message || agent.error}</div>
          </>
        )}
        <details className="ai-help">
          <summary>
            <ChevronRightIcon />
            Como usar o MCP
          </summary>
          <ol>
            <li>
              Para o ChatGPT Desktop com o plugin Oliva ou para o Codex local,
              use a autorização assistida no Windows. Para outros aplicativos,
              gere uma configuração manual por cliente.
            </li>
            <li>
              Na configuração manual, adicione a entrada <b>oliva</b> aos
              servidores MCP do aplicativo, preservando as outras entradas.
              Reinicie o cliente e mantenha o Oliva aberto.
            </li>
            <li>
              No Oliva, confirme se o aplicativo aparece como conectado.
              Selecione uma coluna ou deixe o quadro sem seleção para criar uma
              nova.
            </li>
            <li>
              Peça ao agente{" "}
              <em>“Use o Oliva para organizar as entregas da semana.”</em>{" "}
              Revise as alterações antes de aceitar.
            </li>
          </ol>
        </details>
      </div>
    </aside>
  );
}

const changeIcons = {
  add: PlusIcon,
  edit: PencilIcon,
  move: ArrowsRightLeftIcon,
  remove: MinusIcon,
  rename: PencilIcon,
};
const labels = {
  add: "Adicionado",
  edit: "Alterado",
  rename: "Renomeada",
  move: "Movido",
  remove: "Removido",
};
function Change({ changes, item, catalog }) {
  const title = item?.title || changes.at(-1).title;
  const kinds = [...new Set(changes.map(c=>c.kind))];
  const label = kinds.map(k=>labels[k]).join(" · ");
  return (
    <details className="ai-change">
      <summary aria-label={title+" · "+label} title={label} data-removed={kinds.includes("remove") || undefined}>
        <ItemSymbol title={title} type={catalog.get(item?.type)} />
        <span className="ai-label" title={title}>{title}</span>
        {kinds.map(kind=>{
          const Icon=changeIcons[kind];
          return <Icon className="ai-indicator" aria-hidden="true" key={kind}/>;
        })}
      </summary>
      {changes.map((c,i)=><div key={i} className="ai-diff">
      {c.detail && <p>{c.detail}</p>}
      {c.before !== undefined && (
        <>
          {c.kind!=="add" && <><b>Antes</b>
          <p>{c.before || "Sem texto"}</p></>}
          <b>{c.kind==="add"?"Nota":"Proposta"}</b>
          <p>{c.after || "Sem texto"}</p>
        </>
      )}
      </div>)}
    </details>
  );
}
export function AgentColumn({ agent, catalog }) {
  const { base, proposal, name, fresh } = agent.job;
  const col = proposal?.column || base;
  const original = walk([base]),
    result = walk([col]);
  const groups = new Map();
  const moved = new Set();
  for (const c of proposal?.changes || []) {
    const key = c.id;
    if (c.kind === "move") moved.add(key);
    const prior = original.get(c.id);
    const removed = c.kind === "remove" && prior;
    const info = removed
      ? {
          ...c,
          title: prior.item.title,
          detail:
            [...prior.path, prior.item].map((n) => n.title).join(" / ") +
            "\n" +
            c.detail,
        }
      : c;
    if (!result.has(key) && !removed) continue;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(info);
  }
  function children(parent) {
    const rows = reviewChildren(original.get(parent.id)?.item, parent, result, moved);
    return rows.length ? <ul>{rows.map(tree)}</ul> : null;
  }
  function tree(n) {
    const removed = !result.has(n.id);
    const changes = !n.moveOrigin && (groups.get(n.id) || (removed ? [{kind:"remove", title:n.title}] : null));
    return (
      <li key={n.moveOrigin ? "origin:"+n.id : n.id}
          className={n.moveOrigin ? "ai-move-origin" : undefined}
          aria-label={n.moveOrigin ? n.title+" · Posição original" : undefined}
          aria-disabled={n.moveOrigin || undefined}>
        {changes ? (
          <Change changes={changes} item={n} catalog={catalog}/>
        ) : (
          <div className="ai-unchanged">
            <ItemSymbol title={n.title} type={catalog.get(n.type)}/>
            <span className="ai-label" title={n.title}>{n.title}</span>
          </div>
        )}
        {!removed && !n.moveOrigin && children(n)}
      </li>
    );
  }
  return (
    <section
      className={"card ai-card " + (proposal ? "ai-ready" : "ai-busy")}
      data-col={base.id}
      aria-label={col.title}
      data-focus-col="true"
    >
      <header>
        <SparklesIcon title={proposal ? "Proposta de "+name : name} />
        <h2 title={col.title}>{col.title}</h2>
        {!fresh && col.title!==base.title && <PencilIcon title={"Antes · "+base.title}/>}
        <LockClosedIcon />
      </header>
      {!proposal && <div className="ai-progress" role="status">
        {fresh ? "IA criando coluna" : "IA editando"}
        <span>{name}</span>
      </div>}
      {proposal ? (
        <div className="scroll-tree ai-tree">
          {children(col)}
        </div>
      ) : (
        <div aria-hidden="true" className="ai-skeleton">
          {[62, 44, 72, 53, 65, 46, 58, 36].map((w, i) => (
            <i key={i} style={{ width: w + "%", marginLeft: i % 4 ? 24 : 0 }} />
          ))}
        </div>
      )}
      <footer className="ai-actions">
        <button onClick={agent.stop}>
          {proposal ? "Rejeitar" : "Cancelar"}
        </button>
        {proposal && (
          <button className="ai-primary" onClick={agent.accept}>
            <CheckIcon />
            Aceitar
          </button>
        )}
      </footer>
    </section>
  );
}

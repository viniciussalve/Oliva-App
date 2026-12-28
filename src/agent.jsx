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
export function AgentButton({ agent, onClick, buttonRef }) {
  const connected = agent.clients.some((c) => c.connected);
  return (
    <button
      ref={buttonRef}
      type="button"
      className="return-models ai-trigger"
      title={connected ? "IA conectada" : "Conectar IA"}
      aria-label="Conectar IA"
      aria-haspopup="dialog"
      data-live={connected || undefined}
      onClick={onClick}
    >
      <SparklesIcon />
    </button>
  );
}
export function AgentGuide({ panel, agent, close }) {
  const [name, setName] = useState(""),
    [config, setConfig] = useState(null),
    [format, setFormat] = useState("JSON"),
    [message, setMessage] = useState(""),
    [confirm, setConfirm] = useState("");
  const code = useRef();
  const [adding, setAdding] = useState(false);
  const [pending, setPending] = useState(false);
  const hasApps = agent.clients.length > 0;
  const listing = hasApps && !adding && !config;
  const assisted = !!desktop?.connectCodex;
  const codex = agent.clients.find((c) => c.codex);
  const canConnect =
    assisted && !agent.clients.some((c) => c.name.toLowerCase() === "codex");
  async function connectCodex() {
    if (pending) return;
    setPending(true);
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
  const toml =
    config &&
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
    setMessage("");
    try {
      setConfig(await desktop.create(name.trim()));
      setAdding(false);
      setFormat(/codex/i.test(name) ? "TOML" : "JSON");
      setName("");
    } catch {
      setMessage("Use um nome diferente para cada aplicativo.");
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
                        const live = (await desktop.list()).filter(
                          (c) => c.connected,
                        );
                        setMessage(
                          live.length
                            ? "Conexão ativa com " +
                                live.map((c) => c.name).join(", ") +
                                "."
                            : "Nenhum cliente conectado. Reinicie o cliente MCP e tente novamente.",
                        );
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
                        data-online={c.connected || undefined}
                      >
                        {c.connected
                          ? "Conectado"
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
                              if (id === c.id) setConfig(null);
                              setConfirm("");
                              setMessage(
                                removed === false
                                  ? "Acesso revogado. Confira a entrada oliva no Codex e remova a configuração antiga."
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
                  </p>
                ) : (
                  codex && (
                    <p role="status">
                      {codex.connected
                        ? "Faça seu pedido no Codex. Revise as alterações no Oliva antes de aceitar."
                        : "Mantenha o Oliva aberto. Reabra o Codex e peça para usar o Oliva."}
                    </p>
                  )
                )}
              </>
            )}
            {!adding && !config && !confirm && (
              <>
                {canConnect && (
                  <section className="ai-codex">
                    <h3>Codex local</h3>
                    <p>
                      O Oliva vai cadastrar o servidor <b>oliva</b> no seu
                      perfil do Codex. A credencial fica protegida pelo Windows.
                    </p>
                    <p>
                      Ao iniciar uma tarefa, o Codex pode enviar títulos, tipos
                      e notas da coluna em foco ao provedor de IA. Anexos ficam
                      de fora.
                    </p>
                    <button
                      className="ai-primary"
                      disabled={pending}
                      onClick={connectCodex}
                    >
                      <ShieldCheckIcon />
                      {pending ? "Configurando…" : "Autorizar Codex"}
                    </button>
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
                  <label htmlFor="client-name">Nome do aplicativo</label>
                  <input
                    id="client-name"
                    autoFocus={adding}
                    value={name}
                    maxLength={48}
                    placeholder="Ex. Codex"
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
                  <p>
                    Credencial exibida uma única vez. Copie apenas para a
                    configuração MCP do aplicativo autorizado. Nunca cole no
                    chat.
                  </p>
                  <div className="ai-actions">
                    <button
                      onClick={() => {
                        setConfig(null);
                        setMessage("");
                      }}
                    >
                      Concluir
                    </button>
                    <button className="ai-primary" onClick={copy}>
                      <ClipboardDocumentIcon />
                      Copiar
                    </button>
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
              Para o Codex local, use a autorização assistida no Oliva para
              Windows. Para outros aplicativos, gere uma configuração manual por
              cliente.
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

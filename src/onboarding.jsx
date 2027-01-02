import React, { useLayoutEffect, useRef, useState } from "react";
import {
  ArrowLeftIcon, ArrowRightIcon, ArrowUpTrayIcon, CheckCircleIcon,
  CheckIcon, DocumentTextIcon, ExclamationCircleIcon, FolderIcon, LightBulbIcon,
  PlusIcon, SquaresPlusIcon, ViewColumnsIcon, XMarkIcon,
} from "@heroicons/react/24/outline";
import { column, materialize, suggestEmoji } from "./model";
import { ActionButton } from "./oliva";
import { mobile as compactLayout } from "./storage";
import { builtInTemplates } from "./templates";
import { FolderArt, IconButton, Mark, Sheet } from "./ui";

function GuideSheet({ step, children, ...props }) {
  return (
    <Sheet
      title="Guia do Oliva"
      kind={"onboarding" + (step === 4 ? " board-guide" : "")}
      closeLabel="Fechar guia"
      describedBy="guide-intro"
      extra={
        <>
          <Mark />
          <div className="guide-progress">
            <span role="status">Etapa {step} de 4</span>
            <div aria-hidden="true">
              {[1, 2, 3, 4].map(n => <i key={n} data-filled={n <= step || undefined} />)}
            </div>
          </div>
        </>
      }
      {...props}
    >
      {children}
    </Sheet>
  );
}

function GuideFolder({ title, subtitle }) {
  return (
    <div className="space-folder">
      <FolderArt leaves={[{ title, text: subtitle }, { title: "" }]} />
    </div>
  );
}

function Illustration({ spaces }) {
  return (
    <div className="guide-scene" aria-hidden="true">
      <div className={spaces ? "guide-folders" : "guide-project"}>
        {spaces ? (
          <>
            <GuideFolder title="Pessoal" subtitle="Próxima viagem" />
            <GuideFolder title="Trabalho" subtitle="Projetos" />
          </>
        ) : (
          <>
            <GuideFolder title="Pessoal" subtitle="Meu jardim" />
            <div className="guide-paper">
              <strong><span>🌿</span> Meu jardim</strong>
              <span><CheckCircleIcon /> Escolher plantas</span>
              <span><CheckCircleIcon /> Comprar vasos</span>
              <span><DocumentTextIcon /> Cuidados</span>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

function PreviewItems({ items }) {
  return (
    <ul>
      {items.map(item => (
        <li key={item.title}>
          <span><FolderIcon aria-hidden="true" />{item.title}</span>
          {!!item.items.length && <PreviewItems items={item.items} />}
        </li>
      ))}
    </ul>
  );
}

function GuideField({ space, value, change, disabled }) {
  const missing = !value.trim();
  return (
    <div className="guide-field">
      <label htmlFor="guide-name">{space ? "Nome do espaço" : "Nome da coluna"}</label>
      <input
        id="guide-name"
        className="text-input"
        name={space ? "space" : "column"}
        value={value}
        onChange={e => change(e.target.value)}
        required
        maxLength={120}
        autoComplete="off"
        placeholder={space ? "Ex. Meu jardim" : "Ex. Ideias"}
        disabled={disabled}
        aria-invalid={missing || undefined}
        aria-describedby={missing ? "guide-required" : space ? "guide-intro guide-hint" : undefined}
      />
      {missing && (
        <span id="guide-required" role="status">
          {space ? "Dê um nome ao espaço para continuar." : "Dê um nome à coluna para criar o espaço."}
        </span>
      )}
    </div>
  );
}

function ColumnPicker({ model, choose, title, disabled }) {
  return (
    <div className="guide-picker">
      <fieldset disabled={disabled}>
        <legend>Modelo da coluna</legend>
        {[null, ...builtInTemplates].map(t => {
          const name = t?.title ?? "Em branco";
          return (
            <label key={name}>
              <input type="radio" name="model" value={name}
                checked={model === t} onChange={() => choose(t)} />
              <span aria-hidden="true">{t ? t.emoji : <PlusIcon />}</span>
              {name}
              {model === t && <CheckIcon aria-hidden="true" />}
            </label>
          );
        })}
      </fieldset>
      <div className="guide-preview" aria-label="Prévia da coluna" role="group">
        <strong>
          <span aria-hidden="true">{model?.emoji ?? suggestEmoji(title)}</span>
          <span className="ellipsis">{title || "Sem título"}</span>
        </strong>
        <div aria-live="polite" aria-atomic="true">
          {model ? <PreviewItems items={model.items} /> : (
            <div className="guide-empty">
              <FolderIcon aria-hidden="true" />
              <span>Adicione seus itens no quadro. Para reutilizar a estrutura, abra o menu da coluna e escolha <b>Salvar como modelo</b>.</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export function Onboarding({ firstRun, close, showBoard, restore, create }) {
  const [step, go] = useState(1);
  const [name, setName] = useState(firstRun ? "Meu espaço" : "Novo espaço");
  const [model, choose] = useState(null);
  const [customTitle, rename] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, fail] = useState("");
  const form = useRef(null);
  const upload = useRef(null);
  const title = customTitle ?? model?.title ?? "Minha coluna";

  useLayoutEffect(() => {
    const el = form.current;
    el.parentElement.scrollTop = 0;
    if (step === 1) {
      el.querySelector("[data-focus]").focus({ preventScroll: true });
      return;
    }
    const input = step === 2 && !matchMedia(compactLayout).matches && el.elements.space;
    (input || el.querySelector("h3")).focus({ preventScroll: true });
    if (input) input.select();
  }, [step]);

  useLayoutEffect(() => {
    if (error) form.current.querySelector('[role="alert"]')?.focus();
  }, [error]);

  async function importFile(event) {
    const file = event.target.files[0];
    if (!file || busy) return;
    event.target.value = "";
    setBusy(true);
    fail("");
    try {
      await restore(file);
    } catch {
      setBusy(false);
      fail("Não foi possível abrir o backup. Escolha um arquivo JSON exportado pelo Oliva.");
    }
  }

  async function submit(event) {
    event.preventDefault();
    if (busy || (step > 1 && !name.trim()) || (step === 3 && !title.trim())) return;
    if (step < 3) {
      fail("");
      go(step + 1);
      return;
    }
    setBusy(true);
    fail("");
    try {
      const items = model ? materialize(model.items) : [];
      await create(name.trim(), column(title.trim(), items, model?.emoji));
    } catch (e) {
      setBusy(false);
      fail(e instanceof DOMException || !e.message
        ? "Não foi possível criar o espaço. Confira o armazenamento disponível e tente novamente."
        : e.message);
    }
  }

  const actions = step > 1 && (
    <div className="guide-actions">
      <ActionButton icon={ArrowLeftIcon} variant="quiet" disabled={busy}
        onClick={() => { fail(""); go(step - 1); }}>
        Voltar
      </ActionButton>
      <ActionButton variant="primary" type="submit" form="guide-setup"
        disabled={busy || !name.trim() || (step === 3 && !title.trim())}>
        {step === 2 ? "Continuar" : busy ? "Criando…" : "Criar espaço"}
        {!busy && <ArrowRightIcon aria-hidden="true" />}
      </ActionButton>
    </div>
  );
  return (
    <GuideSheet step={step} close={close} busy={busy} footer={actions}>
      <form id="guide-setup" ref={form} onSubmit={submit} className="guide-form" data-step={step}>
        {step === 1 && (
          <>
            <Illustration />
            <div className="guide-copy" id="guide-intro">
              <h3>Um lugar para suas ideias</h3>
              <p>Use o Oliva para organizar projetos em colunas, escrever notas e dividir tarefas em passos menores.</p>
            </div>
            <div className="guide-actions">
              <ActionButton data-focus variant="primary" type="submit" disabled={busy}>
                {firstRun ? "Começar" : "Criar novo espaço"} <ArrowRightIcon aria-hidden="true" />
              </ActionButton>
              {(firstRun || showBoard) && (
                <ActionButton variant="secondary" icon={ViewColumnsIcon} disabled={busy}
                  onClick={firstRun ? close : showBoard}>
                  {firstRun ? "Usar exemplos" : "Conhecer o quadro"}
                </ActionButton>
              )}
            </div>
            {firstRun && (
              <>
                <input type="file" ref={upload} hidden accept=".json,application/json" onChange={importFile} />
                <ActionButton icon={ArrowUpTrayIcon} variant="quiet"
                  disabled={busy} onClick={() => upload.current.click()}>
                  {busy ? "Lendo backup…" : "Importar backup"}
                </ActionButton>
              </>
            )}
          </>
        )}
        {step === 2 && (
          <>
            <Illustration spaces />
            <div className="guide-copy" id="guide-intro">
              <h3 tabIndex={-1}>Um espaço para cada projeto</h3>
              <p>Cada espaço tem seu próprio quadro. Para alternar entre eles, selecione o nome no topo e escolha <strong>Espaços</strong>.</p>
            </div>
            <GuideField space value={name} change={setName} />
            <p id="guide-hint" className="guide-hint">
              {!showBoard || firstRun
                ? "O Oliva salva tudo " + (window.olivaDesktop ? "neste computador." : "neste navegador.")
                : "Você vai criar um novo espaço. O atual ficará como está."}
            </p>
          </>
        )}
        {step === 3 && (
          <>
            <div className="guide-copy" id="guide-intro">
              <h3 tabIndex={-1}>Sua primeira coluna</h3>
              <p>Agrupe itens por assunto. Comece em branco ou escolha um modelo e adapte os itens depois.</p>
            </div>
            <ColumnPicker model={model} choose={choose} title={title.trim()} disabled={busy} />
            <GuideField value={title} change={rename} disabled={busy} />
          </>
        )}
        {error && (
          <p className="guide-error" role="alert" tabIndex={-1}>
            <ExclamationCircleIcon aria-hidden="true" />
            {error}
          </p>
        )}
      </form>
    </GuideSheet>
  );
}

export function BoardGuide({ col, mobile, close, start }) {
  useLayoutEffect(() => {
    document.querySelector("[data-guide-add]")?.closest(".card")
      ?.scrollIntoView({ block: "nearest", inline: "start" });
  }, [col.id, mobile]);
  const first = col.items[0];
  const actions = (
    <div className="guide-actions">
      <ActionButton variant="quiet" onClick={close}>Concluir</ActionButton>
      <ActionButton data-focus variant="primary" onClick={start}>
        {first ? "Abrir primeiro item" : "Criar primeiro item"}
        <ArrowRightIcon aria-hidden="true" />
      </ActionButton>
    </div>
  );
  return (
    <GuideSheet step={4} close={close} footer={actions}>
      <div className="guide-copy" id="guide-intro">
        <h3>Dentro do seu quadro</h3>
        <p>
          {first ? <>Comece por <strong>{first.title}</strong>, o primeiro item da coluna <strong>{col.title}</strong>.</>
            : <>A coluna <strong>{col.title}</strong> está pronta para receber sua primeira ideia.</>}
        </p>
      </div>
      <ul className="guide-tips">
        <li><PlusIcon aria-hidden="true" /><span>Use o <strong>+</strong> no topo da coluna para criar um item.</span></li>
        <li><DocumentTextIcon aria-hidden="true" /><span>
          {mobile ? "Toque em um item" : "Clique duas vezes em um item ou pressione Enter"} para escrever notas e adicionar subitens.
        </span></li>
        <li><SquaresPlusIcon aria-hidden="true" /><span>Em <strong>{mobile ? "Nova" : "Nova coluna"}</strong>, adicione outra coluna ou escolha um modelo.</span></li>
      </ul>
    </GuideSheet>
  );
}

export function EditorHint({ close }) {
  return (
    <aside className="editor-hint" aria-label="Dica de edição">
      <LightBulbIcon aria-hidden="true" />
      <p>Digite <strong>/</strong> em uma linha vazia para inserir uma lista ou imagem. Use <strong>+ Novo</strong> no rodapé para adicionar um subitem.</p>
      <IconButton icon={XMarkIcon} label="Fechar dica" onClick={close} />
    </aside>
  );
}

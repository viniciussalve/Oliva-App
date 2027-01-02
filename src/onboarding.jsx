import React, { useLayoutEffect, useRef, useState } from "react";
import {
  ArrowLeftIcon, ArrowRightIcon, ArrowUpTrayIcon, CheckCircleIcon,
  CheckIcon, CursorArrowRaysIcon, DocumentTextIcon, EllipsisHorizontalIcon,
  ExclamationCircleIcon, FolderIcon, FolderOpenIcon, MagnifyingGlassIcon,
  PencilIcon, PlusIcon, RectangleStackIcon, SparklesIcon, ViewColumnsIcon, XMarkIcon,
} from "@heroicons/react/24/outline";
import { column, materialize, suggestEmoji } from "./model";
import { ActionButton } from "./oliva";
import { motionTiming, prefersMotion } from "./spring";
import { builtInTemplates } from "./templates";
import { FolderArt, IconButton, Mark, Sheet } from "./ui";

const steps = ["Guia do Oliva", "Seu espaço", "Sua coluna", "Seu quadro"];

// Setup, backup confirmation and the first real board use the same sheet.
export function GuideSheet({ step, from, title = steps[0], children, actions, ...props }) {
  const page = useRef(null);
  const heading = step === 1 ? title : steps[step - 1];
  useLayoutEffect(() => {
    const el = page.current;
    el.parentElement.scrollTop = 0;
    if (!from || !prefersMotion()) return;
    const body = el.closest(".sheet-body");
    const timing = motionTiming(body, "surface");
    const height = body.animate(
      [{ height: from.height + "px" }, { height: body.offsetHeight + "px" }],
      { ...timing, id: "guide-size" },
    );
    // The folder stays on the canvas between the first two steps.
    const content = from.step < 3 && step < 3 ? el.querySelector(".guide-content") : el;
    const slide = content.animate(
      [{ translate: Math.sign(step - from.step) * 16 + "px 0", opacity: 0.25 }, { translate: "0 0", opacity: 1 }],
      { ...timing, id: "guide-page" },
    );
    return () => {
      height.cancel();
      slide.cancel();
    };
  }, [step, from]);

  return (
    <Sheet
      title={title}
      heading={heading}
      kind="onboarding"
      closeLabel="Fechar guia"
      describedBy={step === 4 ? "guide-progress guide-cue" : "guide-progress"}
      extra={
        <>
          <Mark />
          <div className="guide-progress">
            <span id="guide-progress" className="guide-sr" role="status" aria-atomic="true">
              Etapa {step} de {steps.length}{step > 1 && `: ${heading}`}
            </span>
            {steps.map((name, i) => (
              <i key={name} aria-hidden="true" data-current={i + 1 === step || undefined} />
            ))}
          </div>
        </>
      }
      footer={<div className="guide-actions" data-step={step}>{actions}</div>}
      {...props}
    >
      <div ref={page} className="guide-page" data-step={step} data-transition={!!from || undefined}>
        {children}
      </div>
    </Sheet>
  );
}

function Illustration({ name, editing }) {
  return (
    <div className="guide-scene" aria-hidden="true">
      <div className={editing ? "guide-folder" : "guide-project"}>
        <div className="space-folder">
          <FolderArt leaves={[{ title: editing ? name.trim() : "Pessoal", text: editing ? "" : "Meu jardim" }, { title: "" }]} />
        </div>
        <div className="guide-paper">
          <strong><span>🌿</span> Meu jardim</strong>
          <span><CheckCircleIcon /> Escolher plantas</span>
          <span><CheckCircleIcon /> Comprar vasos</span>
          <span><DocumentTextIcon /> Cuidados</span>
        </div>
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
  const label = space ? "Nome do espaço" : "Nome da coluna";
  return (
    <div className="guide-field">
      <label className="guide-sr" htmlFor="guide-name">{label}</label>
      <input
        id="guide-name"
        className="text-input"
        name={space ? "space" : "column"}
        value={value}
        onChange={e => change(e.target.value)}
        required
        maxLength={120}
        autoComplete="off"
        placeholder={label}
        disabled={disabled}
        aria-invalid={missing || undefined}
        aria-describedby={missing ? "guide-required" : undefined}
      />
      <PencilIcon aria-hidden="true" />
      {missing && <span id="guide-required" role="status">{space ? "Dê um nome ao espaço." : "Dê um nome à coluna."}</span>}
    </div>
  );
}

function ColumnPicker({ model, choose, title, rename, disabled }) {
  return (
    <div className="guide-picker">
      <fieldset disabled={disabled}>
        <legend className="guide-sr">Modelo da coluna</legend>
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
        <div className="guide-column-name">
          <span aria-hidden="true">{model?.emoji ?? suggestEmoji(title.trim())}</span>
          <GuideField value={title} change={rename} disabled={disabled} />
        </div>
        <div className="guide-items" aria-live="polite" aria-atomic="true">
          {model ? <PreviewItems items={model.items} /> : (
            <div className="guide-empty">
              <FolderOpenIcon aria-hidden="true" />
              <span className="guide-sr">Coluna vazia</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export function Onboarding({ mobile, firstRun, close, showBoard, restore, create }) {
  const [{ step, from }, go] = useState({ step: 1 });
  const [name, setName] = useState(firstRun ? "Meu espaço" : "Novo espaço");
  const [model, choose] = useState(null);
  const [customTitle, rename] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, fail] = useState("");
  const form = useRef(null);
  const upload = useRef(null);
  const title = customTitle ?? model?.title ?? "Minha coluna";

  // Capture the visible height, including an interrupted transition. The
  // final step mounts on a new board and needs the same starting point.
  function origin() {
    return { step, height: form.current.closest(".sheet-body").offsetHeight };
  }
  function changeStep(next) {
    fail("");
    go({ step: next, from: origin() });
  }

  useLayoutEffect(() => {
    const el = form.current;
    const input = step === 2 && !mobile ? el.elements.space : null;
    const target = step === 1 ? el.closest(".sheet-body").querySelector("[data-focus]") : input || el;
    target.focus({ preventScroll: true });
    input?.select();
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
    if (step < 3) return changeStep(step + 1);
    setBusy(true);
    fail("");
    try {
      const items = model ? materialize(model.items) : [];
      await create(name.trim(), column(title.trim(), items, model?.emoji), origin());
    } catch (e) {
      setBusy(false);
      fail(e instanceof DOMException || !e.message
        ? "Não foi possível criar o espaço. Confira o armazenamento disponível e tente novamente."
        : e.message);
    }
  }

  const actions = step === 1 ? (
    <>
      {(firstRun || showBoard) && (
        <ActionButton variant="secondary" icon={ViewColumnsIcon} disabled={busy}
          onClick={firstRun ? close : () => showBoard(origin())}>
          {firstRun ? "Usar exemplos" : "Conhecer o quadro"}
        </ActionButton>
      )}
      <ActionButton data-focus variant="primary" type="submit" form="guide-setup" disabled={busy}>
        {firstRun ? "Começar" : "Criar novo espaço"}
      </ActionButton>
      {firstRun && (
        <ActionButton icon={ArrowUpTrayIcon} variant="quiet" disabled={busy} onClick={() => upload.current.click()}>
          {busy ? "Lendo backup…" : "Importar backup"}
        </ActionButton>
      )}
    </>
  ) : (
    <>
      <IconButton icon={ArrowLeftIcon} label="Voltar" disabled={busy} onClick={() => changeStep(step - 1)} />
      {step === 2 ? (
        <ActionButton variant="primary" icon={ArrowRightIcon} label="Continuar" type="submit" form="guide-setup"
          disabled={busy || !name.trim()} />
      ) : (
        <ActionButton variant="primary" type="submit" form="guide-setup" disabled={busy || !name.trim() || !title.trim()}>
          {busy ? "Criando…" : "Criar espaço"}
        </ActionButton>
      )}
    </>
  );
  return (
    <GuideSheet step={step} from={from} close={close} busy={busy} actions={actions}>
      <form id="guide-setup" ref={form} onSubmit={submit} className="guide-form" tabIndex={-1} aria-label={steps[step - 1]}>
        {step < 3 && <Illustration editing={step === 2} name={name} />}
        <div className="guide-content">
          {step === 1 && firstRun && (
            <input type="file" ref={upload} hidden accept=".json,application/json" onChange={importFile} />
          )}
          {step === 2 && <GuideField space value={name} change={setName} />}
          {step === 3 && <ColumnPicker model={model} choose={choose} title={title} rename={rename} disabled={busy} />}
          {error && (
            <p className="guide-error" role="alert" tabIndex={-1}>
              <ExclamationCircleIcon aria-hidden="true" />
              {error}
            </p>
          )}
        </div>
      </form>
    </GuideSheet>
  );
}

function BoardPreview({ col, mobile, start }) {
  const first = col.items[0];
  const cue = first
    ? (mobile ? "Toque no item para editar" : "Dois cliques ou Enter para editar")
    : (mobile ? "Toque no + para criar um item" : "Clique no + para criar um item");
  const pointer = mobile ? <i className="guide-touch" aria-hidden="true" /> : <CursorArrowRaysIcon className="guide-cursor" aria-hidden="true" />;
  const add = !first && (
    <button className="guide-add" type="button" onClick={start} aria-label={`Adicionar item em ${col.title}`}>
      <PlusIcon aria-hidden="true" />{pointer}
    </button>
  );
  return (
    <figure className="guide-board">
      <div className="guide-scene">
        <div className="guide-paper">
          <strong>
            {col.emoji}<span className="ellipsis">{col.title}</span>
            {!mobile && add}<EllipsisHorizontalIcon aria-hidden="true" />
          </strong>
          {first && (
            <button type="button" className="guide-target" aria-label={`Abrir ${first.title}`}
              onClick={e => { if (mobile || !e.detail || e.detail === 2) start(); }}>
              <FolderIcon aria-hidden="true" /><span className="ellipsis">{first.title}</span>{pointer}
            </button>
          )}
          {col.items.slice(1, mobile ? 2 : 3).map(item => (
            <span key={item.id} aria-hidden="true"><FolderIcon /><span className="ellipsis">{item.title}</span></span>
          ))}
          {mobile && !first && (
            <div className="guide-dock">
              <span aria-hidden="true"><RectangleStackIcon /><ViewColumnsIcon /><MagnifyingGlassIcon /><SparklesIcon /></span>
              {add}
            </div>
          )}
        </div>
      </div>
      <figcaption id="guide-cue">{cue}</figcaption>
    </figure>
  );
}

export function BoardGuide({ col, mobile, close, start, from }) {
  const first = col.items[0];
  const actions = (
    <>
      <ActionButton variant="quiet" onClick={close}>Concluir</ActionButton>
      <ActionButton data-focus variant="primary" onClick={start}>
        {first ? "Abrir primeiro item" : "Criar primeiro item"}
      </ActionButton>
    </>
  );
  return (
    <GuideSheet step={4} from={from} close={close} actions={actions} scrollLabel="Dicas do quadro">
      <BoardPreview col={col} mobile={mobile} start={start} />
    </GuideSheet>
  );
}

export function EditorHint({ close }) {
  return (
    <aside className="editor-hint" aria-label="Dica de edição">
      <span><kbd>/</kbd> Comandos</span>
      <span><kbd>+ Novo</kbd> Subitem</span>
      <IconButton icon={XMarkIcon} label="Fechar dica" onClick={close} />
    </aside>
  );
}

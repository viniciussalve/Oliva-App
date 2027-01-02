import React, { useLayoutEffect, useRef, useState } from "react";
import {
  ArrowLeftIcon, ArrowRightIcon, ArrowUpTrayIcon, CheckCircleIcon,
  CheckIcon, DocumentTextIcon, ExclamationCircleIcon, FolderIcon, LightBulbIcon,
  PlusIcon, SquaresPlusIcon, ViewColumnsIcon, XMarkIcon,
} from "@heroicons/react/24/outline";
import { column, materialize, suggestEmoji } from "./model";
import { ActionButton } from "./oliva";
import { motionTiming, prefersMotion } from "./spring";
import { builtInTemplates } from "./templates";
import { FolderArt, IconButton, Mark, Sheet } from "./ui";

function GuideSheet({ step, children, ...props }) {
  return (
    <Sheet
      title="Guia do Oliva"
      kind={"onboarding" + (step === 4 ? " board-guide" : "")}
      closeLabel="Fechar guia"
      describedBy="guide-intro"
      scrollLabel={step === 4 ? "Dicas do quadro" : undefined}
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
        <GuideFolder title="Pessoal" subtitle="Meu jardim" />
        <GuideFolder title="Trabalho" subtitle="Projetos" />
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

export function Onboarding({ mobile, firstRun, close, showBoard, restore, create }) {
  const [step, go] = useState(1);
  const [name, setName] = useState(firstRun ? "Meu espaço" : "Novo espaço");
  const [model, choose] = useState(null);
  const [customTitle, rename] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, fail] = useState("");
  const form = useRef(null);
  const upload = useRef(null);
  const previous = useRef(null);
  const title = customTitle ?? model?.title ?? "Minha coluna";

  function changeStep(next) {
    // Read the visible height before React replaces the page, including a
    // partially finished transition if the user immediately goes back.
    previous.current = {
      height: form.current.closest(".sheet-body").offsetHeight,
      direction: Math.sign(next - step),
      sameScene: step < 3 && next < 3,
    };
    fail("");
    go(next);
  }

  useLayoutEffect(() => {
    const el = form.current;
    el.parentElement.scrollTop = 0;
    const input = step === 2 && !mobile ? el.elements.space : null;
    const target = step === 1 ? el.querySelector("[data-focus]") : input || el.querySelector("h3");
    target.focus({ preventScroll: true });
    input?.select();

    const from = previous.current;
    previous.current = null;
    if (!from || !prefersMotion()) return;
    const body = el.closest(".sheet-body");
    const timing = motionTiming(body, "surface");
    const height = body.animate(
      [{ height: from.height + "px" }, { height: body.offsetHeight + "px" }],
      { ...timing, id: "guide-size" },
    );
    const content = from.sameScene ? el.querySelector(".guide-content") : el;
    const page = content.animate(
      [{ translate: from.direction * 16 + "px 0", opacity: 0.25 }, { translate: "0 0", opacity: 1 }],
      { ...timing, id: "guide-page" },
    );
    return () => {
      height.cancel();
      page.cancel();
    };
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
        onClick={() => changeStep(step - 1)}>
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
        {step < 3 && <Illustration spaces={step === 2} />}
        <div className="guide-content">
          {step === 1 && (
            <>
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
              <div className="guide-copy" id="guide-intro">
                <h3 tabIndex={-1}>Um espaço para cada projeto</h3>
                <p>Cada espaço tem seu próprio quadro. Para trocar de espaço,{" "}
                  {mobile
                    ? <>toque em <strong>Espaços</strong> na barra inferior.</>
                    : <>selecione o nome no topo e escolha <strong>Espaços</strong>.</>}
                </p>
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
        </div>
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
        <li><PlusIcon aria-hidden="true" /><span>Crie um item com o <strong>+</strong> {mobile ? "na barra inferior" : "no topo da coluna"}.</span></li>
        <li><DocumentTextIcon aria-hidden="true" /><span>
          {mobile ? "Toque em um item" : "Clique duas vezes em um item ou pressione Enter"} para escrever notas e adicionar subitens.
        </span></li>
        <li><SquaresPlusIcon aria-hidden="true" /><span>Use <strong>{mobile ? "+ Coluna" : "Nova coluna"}</strong> para começar em branco ou com um modelo.</span></li>
        {mobile && <li><ViewColumnsIcon aria-hidden="true" /><span>Deslize a lista para os lados para trocar de coluna.</span></li>}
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

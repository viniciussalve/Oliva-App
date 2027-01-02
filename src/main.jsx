import {SpacesPage} from "./spaces-page";
import { createSpace, downloadBackup, listSpaces, flush } from "./spaces";
import "./spaces.css";
import { watchVerticalScroll } from "./vertical-scroll";
import {useAgent,AgentColumn,AgentButton,AgentGuide} from './agent';
import {attachBoardScroll, leading, position as boardPosition} from "./board-scroll";
import { ItemTabs } from "./item-tabs";
import { MobileColumns, useColumnSwipe, useMobileLayout } from "./mobile";
import { ColumnTemplates } from "./templates";
import { uid, structure, materialize, editNote, suggestEmoji } from "./model";
import { RectangleStackIcon, FunnelIcon } from "@heroicons/react/24/outline";
import React, {
  useState,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
} from "react";
import { createRoot } from "react-dom/client";
import {
  PlusIcon,
  ArrowsPointingOutIcon,
  ArrowsPointingInIcon,
  BookmarkIcon,
  ClipboardIcon,
  ClipboardDocumentIcon,
  ArrowUturnLeftIcon,
  ArrowUturnRightIcon,
  ChevronDownIcon,
  ChevronRightIcon,
  ChevronLeftIcon,
  ChevronDoubleLeftIcon,
  ChevronDoubleRightIcon,
  EllipsisHorizontalIcon,
  MagnifyingGlassIcon,
  ViewColumnsIcon,
  DocumentDuplicateIcon,
  ScissorsIcon,
  ArrowPathRoundedSquareIcon,
  PencilSquareIcon,
  TrashIcon,
  ArrowDownTrayIcon,
  ArrowUpTrayIcon,
  ArrowUpRightIcon,
  XMarkIcon,
  CheckIcon,
  CheckCircleIcon,
  TagIcon,
  MoonIcon,
  SunIcon,
  ExclamationCircleIcon,
  ArrowPathIcon,
  DocumentPlusIcon,
  InformationCircleIcon,
  AcademicCapIcon,
} from "@heroicons/react/24/outline";
import { ActionButton, Structure } from "./oliva";
import {
  node,
  column,
  walk,
  stats,
  copy,
  move,
  draft,
  outline,
  readBackup,
  visibleIds,
  safeURL,
} from "./model";
import {
  start,
  persist,
  loadPosition,
  savePosition,
} from "./storage";
import { useBatch } from "./batch";
import { useColumnClipboard } from "./column-clipboard";
import { BoardColumn, PanelRow } from "./board";
import { Drawer } from "./drawer";
import { BranchMap } from "./diagram";
import { useItemMotion, disclosureState } from "./motion";
import { ColumnRow } from "./move";
import { NoteEditor, validateNote } from "./editor";
import {
  IconButton,
  Mark,
  Symbol,
  ColumnEmojiPicker,
  Choice,
  ActionMenu,
  Sheet,
  Field,
  Search,
  LinkSheet,
  TypeForm,
} from "./ui";
import "./app.css";
import "./interaction.css";
import { smoothCorners } from "./corners";
import "./corners.css";
import "./feedback.css";
import "./item-panel.css";
import "./fluid.css";
import "./mobile.css";
import "./onboarding.css";
import { BoardGuide, EditorHint, GuideSheet, Onboarding } from "./onboarding";

const systemTheme = matchMedia("(prefers-color-scheme: dark)");
function formatSize(bytes) {
  if (!Number.isFinite(bytes) || bytes <= 0) return "";
  if (bytes >= 1024 * 1024)
    return (bytes / (1024 * 1024)).toFixed(1).replace(".", ",") + " MB";
  return Math.max(1, Math.round(bytes / 1024)) + " KB";
}
function cleanNoteLine(line) {
  return line
    .replace(/\[([^\]]+)\]\((https?:\/\/[^)]+)\)/g, "$1")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/__([^_]+)__/g, "$1")
    .trim();
}
function parseReleaseNotes(raw) {
  if (typeof raw !== "string" || !raw.trim()) return [];
  const entries = [];
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || /^\*\*Full Changelog\*\*:/i.test(trimmed)) continue;
    if (/^#{1,4}\s+/.test(trimmed)) {
      const text = cleanNoteLine(trimmed.replace(/^#{1,4}\s+/, ""));
      if (text) entries.push({ kind: "heading", text });
    } else if (/^[-*•]\s+/.test(trimmed)) {
      const text = cleanNoteLine(trimmed.replace(/^[-*•]\s+/, ""));
      if (text) entries.push({ kind: "item", text });
    } else {
      const text = cleanNoteLine(trimmed);
      if (text) entries.push({ kind: "text", text });
    }
    if (entries.length >= 16) break;
  }
  return entries;
}
function applyTheme(dark) {
  document.documentElement.style.colorScheme = dark ? "dark" : "light";
  document.querySelector('meta[name="theme-color"]').content = dark
    ? "#191b18"
    : "#f7f8f3";
  return dark;
}
function initialTheme() {
  let saved;
  try {
    saved = localStorage.getItem("oliva-theme");
  } catch {}
  return applyTheme(saved ? saved === "dark" : systemTheme.matches);
}
initialTheme();
const nextPaint = (fn) =>
  requestAnimationFrame(() => requestAnimationFrame(fn));
const emptyRoute = () => history.replaceState({ oliva: null }, "");
function BoardNavigation({ canvas, count }) {
  const [limits, setLimits] = useState({ start: true, end: false });
  useLayoutEffect(() => {
    const board = canvas.current;
    function update() {
      const start = Math.abs(boardPosition(board)) <= 1,
        end = board.scrollLeft >= board.scrollWidth - board.clientWidth - 1;
      setLimits((old) =>
        old.start === start && old.end === end ? old : { start, end },
      );
    }
    const observer = new ResizeObserver(update);
    observer.observe(board);
    board.addEventListener("scroll", update, { passive: true });
    update();
    return () => {
      observer.disconnect();
      board.removeEventListener("scroll", update);
    };
  }, [canvas, count]);
  function go(e, end) {
    const board = canvas.current;
    board.scrollTo({
      left: end ? board.scrollWidth : leading(board),
      behavior:
        e.detail && !matchMedia("(prefers-reduced-motion: reduce)").matches
          ? "smooth"
          : "instant",
    });
  }
  return (
    <nav aria-label="Navegação entre colunas" className="board-nav">
      <IconButton
        label="Ir para o início"
        icon={ChevronDoubleLeftIcon}
        disabled={limits.start}
        onClick={(e) => go(e, false)}
      />
      <IconButton
        label="Ir para o fim"
        icon={ChevronDoubleRightIcon}
        disabled={limits.end}
        onClick={(e) => go(e, true)}
      />
    </nav>
  );
}
function App({ initial, setScreen, sessionHistory, guideFrom, mobile }) {
  const session=useRef({...initial});
  const [leaving, setLeaving] = useState(false);
  const [retrySave,retry]=useState(0);
  const boardKey="board-"+initial.id;
  function rememberBoard() {
    sessionHistory.set(initial.id, {
      past: past.current, future: future.current,
      version: session.current.version, recent: recentSearches.current,
    });
    if (history.state?.oliva) emptyRoute();
  }
  async function leaveBoard(){
    if (leaving) return;
    if(agent.busy()){finish();notify("Conclua ou cancele a tarefa de IA antes de trocar de espaço.");return}
    try{
      setLeaving(true);
      await flush();
      const spaces=await listSpaces();
      if (agent.busy()) {
        finish();
        return notify("Conclua ou cancele a tarefa de IA antes de trocar de espaço.");
      }
      rememberBoard();
      setScreen({ spaces, back: initial.id });
    }catch{
      finish();notify("Não foi possível salvar. Tente novamente antes de sair.");
      retry(n=>n+1);
    } finally {
      setLeaving(false);
    }
  }
  const updates = window.olivaDesktop?.updates;
  const [installing,setInstalling]=useState(false);
  const [installError,setInstallError]=useState("");
  function openUpdates(event) {
    // The banner disappears while the dialog is open. Return focus to the persistent badge.
    const trigger = (event && document.querySelector(".release-badge")) ||
      document.querySelector(".workspace-name");
    if (!trigger) return;
    setInstallError("");
    dialog({kind:"updates",anchor:{trigger,rect:trigger.getBoundingClientRect(),source:"update-icon"}});
  }
  async function updateNow() {
    if(running.current || !release?.version || job || preview || editingColumn || status!=="Salvo") return;
    running.current=true;
    setInstalling(true);
    setInstallError("");
    try {
      await updates({install:release.version});
    } catch {
      running.current=false;
      setInstalling(false);
      setInstallError("Falha ao atualizar. Verifique novamente.");
    }
  }
  const [release,setRelease] = useState(null);
  const [updateProgress,setUpdateProgress] = useState(null);
  const downloading = updateProgress?.phase === "downloading";
  const verifying = updateProgress?.phase === "verifying";
  const busyDownload = downloading || verifying;
  const [dismissedVersion,setDismissedVersion] = useState("");
  const [checking,setChecking] = useState(false);
  const running = useRef(false);
  async function checkRelease(action) {
    if (!updates || running.current) return;
    running.current = true;
    setChecking(true);
    try {
      const next = await updates(action);
      setRelease(next);
      if (next?.version) {
        setUpdateProgress((prev) =>
          prev?.phase === "downloading" || prev?.phase === "verifying"
            ? { phase: "ready", ...next }
            : prev,
        );
      }
    } catch {
      setRelease({error:"Não foi possível verificar as atualizações."});
    } finally {
      running.current = false;
      setChecking(false);
    }
  }
  useEffect(()=>{
    if(!updates) return;
    const offProgress = window.olivaDesktop?.onUpdateProgress?.((next) => {
      setUpdateProgress(next);
      if (next?.phase === "ready" && next.version) {
        setRelease((prev) => ({ ...(prev || {}), ...next }));
      }
    });
    const refresh = ()=>checkRelease();
    refresh();
    const timer=setInterval(refresh,300000);
    window.addEventListener("focus",refresh);
    return ()=>{
      offProgress?.();
      clearInterval(timer);
      window.removeEventListener("focus",refresh);
    };
  },[updates]);
  useEffect(watchVerticalScroll, []);
  const [dark, setDark] = useState(initialTheme);
  function toggleTheme() {
    setDark(applyTheme(!dark));
    try {
      localStorage.setItem("oliva-theme", dark ? "light" : "dark");
    } catch {}
    finish();
  }
  const [savedBook, setBook] = useState(initial.book);
  const [preview, setPreview] = useState(null);
  const book = preview?.book ?? savedBook;
  const titleInput = useRef(null);
  const panel = useRef(null);
  const returnFocus = useRef(null);
  const didDrag = useRef(false);
  const [closed, setClosed] = useState(new Set(initial.closed));
  const itemMotion = useItemMotion(book, closed);
  const [selected, pick] = useState(initial.selected);
  const [tabs, setTabs] = useState(() =>
    Array.isArray(initial.tabs) ? initial.tabs : [],
  );
  const positions = useRef(new Map());
  const cursors = useRef(new Map());
  const recentSearches = useRef(sessionHistory.get(initial.id)?.recent ?? []);
  const [writing, setWriting] = useState(false);
  const typingBook = useRef(null);
  const restoreTabScroll = React.useCallback(
    (el) => {
      if (el) el.scrollTop = positions.current.get(selected) || 0;
    },
    [selected],
  );
  const [active, setActive] = useState(initial.active);
  const [modal, setModal] = useState(() => {
    if (guideFrom) return { kind: "boardGuide", from: guideFrom };
    if (initial.fresh) return { kind: "welcome", firstRun: true };
    return null;
  });
  const [hintId, setHintId] = useState(null);
  useEffect(() => {
    if (hintId && hintId !== selected) setHintId(null);
  }, [hintId, selected]);
  const [toast, say] = useState(null);
  const [status, setStatus] = useState(
    initial.blocked ? "Sem armazenamento" : "Salvo",
  );
  // Keep the recovery action available while a failed write is being retried.
  const [saveFailed, setSaveFailed] = useState(!!initial.blocked);
  const [epoch, refresh] = useState(0);
  const [slowSave, setSlowSave] = useState(false);
  const closeRequested = useRef(false);
  const discardChanges = useRef(false);
  useLayoutEffect(() => {
    const saving = status === "Salvando";
    if (!saving) {
      setSlowSave(false);
      if (closeRequested.current) {
        closeRequested.current = false;
        if (status === "Salvo") window.close();
        else setModal({ kind: "unsaved" });
      }
    }
    if (status === "Salvo") return;
    const timer = saving && setTimeout(() => setSlowSave(true), 350);
    const drain = () => flush().catch(() => {});
    function protect(e) {
      if (discardChanges.current) return;
      e.preventDefault();
      e.returnValue = true;
      if (window.olivaDesktop) {
        // Only the result of the latest save may close the window.
        if (saving) closeRequested.current = true;
        else setModal({ kind: "unsaved" });
      }
      if (saving) drain();
    }
    window.addEventListener("beforeunload", protect);
    document.addEventListener("visibilitychange", drain);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("beforeunload", protect);
      document.removeEventListener("visibilitychange", drain);
    };
  }, [status]);
  const firstLoad = useRef(!!initial.version);
  const [pending, offer] = useState(null);
  const [panelWidth, width] = useState(() => loadPosition("width") || 480);
  const prior=sessionHistory.get(initial.id);
  const past = useRef(prior?.past || []),
    future = useRef(prior?.future || []),
    last = useRef({}),
    notifyTimer = useRef(),
    canvas = useRef(),
    upload = useRef();
  const index = useMemo(() => walk(book.cols), [book]);
  const catalog = useMemo(
    () => new Map(book.types.map((t) => [t.id, t])),
    [book.types],
  );
  const [spot, focusColumn] = useState(null);
  const [gallery, setGallery] = useState(false);
  const [editingColumn, editColumn] = useState(null);
  const launchButton = useRef(null);
  const aiButton=useRef(null);
  function closeTemplates() {
    setGallery(false);
    requestAnimationFrame(() =>
      (gallery==='ai'?aiButton.current:launchButton.current)?.focus({ preventScroll: true }),
    );
  }
  useLayoutEffect(() => {
    if (gallery) panel.current?.focus({ preventScroll: true });
  }, [gallery]);
  const activeCol = index.get(active)?.col || book.cols[0];
  const entry = index.get(selected);
  const isPanel = !!entry?.parent;
  useLayoutEffect(()=>{
    if (!isPanel) setWriting(false);
  },[isPanel]);
  function toggleWriting() {
    setWriting(!writing);
    requestAnimationFrame(()=>panel.current?.querySelector(".ProseMirror")?.focus({preventScroll:true}));
  }
  const visibleTabs = [...new Set([...tabs, selected])].filter(
    (id) => index.get(id)?.parent,
  );
  useLayoutEffect(() => {
    if (
      visibleTabs.length !== tabs.length ||
      visibleTabs.some((id, i) => id !== tabs[i])
    )
      setTabs(visibleTabs);
  }, [index, selected, tabs]);
  function activateTab(id) {
    if (id === selected) return;
    open(id);
    trail.current.direction = 0;
  }
  function closeTab(id) {
    cursors.current.delete(id);
    positions.current.delete(id);
    const remaining = visibleTabs.filter((k) => k !== id);
    setTabs(remaining);
    if (id === selected) {
      const next =
        remaining[Math.min(visibleTabs.indexOf(id), remaining.length - 1)];
      if (next) activateTab(next);
      else closePanel();
    }
    for (const side of ["back", "next"])
      trail.current[side] = trail.current[side].filter((k) => k !== id);
    positions.current.delete(id);
  }
  const panelOpen = gallery || isPanel;
  const dismiss = gallery ? closeTemplates : closePanel;
  const item = entry?.item;
  const current = modal?.id ? index.get(modal.id) : null;
  const dialog = (m) => {
    if(agent.locked(index.get(m?.id)?.col.id))return notify("Coluna reservada para a IA.");
    setModal(m);
    say(null);
  };
  function notify(message, undo = false, quietOnTouch = false) {
    if (mobile && quietOnTouch) {
      say(null);
      return;
    }
    clearTimeout(notifyTimer.current);
    say({ message, undo });
    notifyTimer.current = setTimeout(() => say(null), 4000);
  }
  const finish = () => setModal(null);
  const batch = useBatch({
    book,
    index,
    closed,
    setClosed,
    change,
    commit,
    finish,
    dialog,
    notify,
    mobile,
    setActive,
    reveal,
    itemMotion,
  });
  const agentTarget=mobile?activeCol.id:spot;
  const agent=useAgent({
    book,catalog,target:agentTarget,notify,
    blocked:!!(leaving||preview||editingColumn||modal||initial.blocked||status==='Não salvo'),
    prepare(id,fresh){
      batch.clear();
      if(entry?.col.id===id)closePanel();
      if(fresh)setActive(id);
      if(!gallery)showCol(id);
    },
    apply(col,fresh){
      if (fresh) col = { ...col, emoji: suggestEmoji(col.title, savedBook.cols) };
      const next={...savedBook,cols:fresh?[...savedBook.cols,col]:savedBook.cols.map(c=>c.id===col.id?col:c)};
      commit(next);
      batch.clear();
      showCol(col.id);
      notify('Proposta aplicada.',true);
    }
  });
  const job=agent.job;
  const visibleCols=job?.fresh?[...book.cols,job.base]:book.cols;
  const visibleActive=job?.fresh&&active===job.base.id?job.base:activeCol;
  function selectColumn(id) {
    batch.clear();
    setGallery(false);
    focusColumn(id);
    setActive(id);
  }
  const { marker, gestureProps } = useColumnSwipe(visibleCols, visibleActive, selectColumn,
    mobile && !leaving && !modal && !panelOpen && !editingColumn && !batch.list.length);
  function menuButton(kind, id, source) {
    const expanded =
      modal?.id === id &&
      modal.kind === kind &&
      modal.anchor?.source === source;
    return {
      "aria-haspopup": mobile && kind !== "type" ? "dialog" : "menu",
      "aria-expanded": mobile && kind !== "type" ? undefined : expanded,
      "aria-controls": expanded ? "action-menu" : undefined,
      onClick(event) {
        if (mobile && kind !== "type") return dialog({ kind, id });
        if (expanded && event.type !== "contextmenu") return finish();
        const target = event.currentTarget;
        const row = event.type === "contextmenu" ? target : null;
        const trigger = row?.querySelector(".node-name, .ol-row-content") ?? target;
        const rect = (row ?? trigger).getBoundingClientRect();
        const point =
          event.type === "contextmenu" && event.clientX
            ? event.clientX
            : undefined;
        dialog({ kind, id, anchor: { source, trigger, rect, point } });
      },
    };
  }
  function add(id = activeCol.id) {
    if(agent.locked(id)||agent.locked(index.get(id)?.col.id)||(!isPanel&&mobile&&agent.locked(active)))return notify("Coluna reservada para a IA.");
    const parent = index.get(id);
    if (parent.path.length >= 150)
      return notify("A hierarquia ficou longa demais.");
    const placeholder = node("Sem título");
    const b = draft(book);
    const map = walk(b.cols);
    map.get(id).item.items.push(placeholder);
    itemMotion([placeholder]);
    setPreview({ book: b, before: snapshot() });
    open(placeholder.id, walk(b.cols));
    return placeholder.id;
  }
  function replacePlaceholder(items) {
    if (!items.length) return;
    if (items.some((n) => stats(n).depth + entry.path.length > 150))
      return notify("A hierarquia ficou longa demais.");
    itemMotion(items);
    const b = change((map) => {
      const r = map.get(selected);
      r.parent.items.splice(r.parent.items.indexOf(r.item), 1, ...items);
    });
    open(items[0].id, walk(b.cols));
  }
  const nova = () => createCol("Sem título", [], true);
  const search = () => dialog({ kind: "search" });
  const manage = () => dialog({ kind: "space" });
  const showCol = (id, inline = "center") => {
    setGallery(false);
    focusColumn(id);
    setActive(id);
    nextPaint(() =>
      document
        .querySelector('[data-col="' + id + '"]')
        ?.scrollIntoView({ block: "nearest", inline }),
    );
  };
  const columns = useColumnClipboard({
    book, index, closed, setClosed, canvas, agent, batch, commit, finish, dialog, notify, showCol,
  });
  function reveal(id) {
    nextPaint(() =>
      document
        .querySelector('.entry[data-node="' + id + '"]')
        ?.scrollIntoView({ block: "nearest", inline: "nearest" }),
    );
  }
  const trail = useRef({ back: [], next: [], direction: 0 });
  const sequential = useMemo(
    () => (isPanel ? visibleIds(entry.col, closed) : []),
    [entry, closed],
  );
  const at = sequential.indexOf(selected);
  const destination = (step) =>
    (step < 0 ? trail.current.back : trail.current.next).findLast(
      (id) => id !== selected && index.get(id)?.parent,
    ) ?? sequential[at + step];
  function navigate(step) {
    const id = destination(step);
    if (!id || preview) return;
    open(id, index, step);
  }
  function pin(id, pointer) {
    const wasPinned = index.get(id).item.pinned;
    if (pointer) itemMotion([]);
    if (wasPinned)
      setClosed((old) => {
        const next = new Set(old);
        for (const a of index.get(id).path) next.delete(a.id);
        return next;
      });
    requestAnimationFrame(() => {
      const row = document.querySelector(
        '.tree [data-node="' + CSS.escape(id) + '"]',
      );
      if (!row) return;
      const scroller = row.closest(".scroll-tree");
      if (!wasPinned) scroller.scrollTop = 0;
      else row.scrollIntoView({ block: "nearest", inline: "nearest" });
      if (!pointer)
        row.querySelector(".row-tools button")?.focus({ preventScroll: true });
    });
    change((map) => {
      const n = map.get(id).item;
      n.pinned = !n.pinned;
    });
  }
  function open(id, map = index, step = 0) {
    if(agent.locked(map.get(id)?.col.id)){finish();return notify("Coluna reservada para a IA.")}
    setGallery(false);
    focusColumn(map.get(id)?.col.id);
    batch.clear();
    const e = map.get(id);
    if (!e?.parent) return;
    if (preview && map === index) {
      if (!walk(savedBook.cols).has(id)) return closePanel();
      setPreview(null);
    }
    finish();
    say(null);
    const t = trail.current;
    if (!isPanel) {
      t.back = [];
      t.next = [];
      t.direction = 0;
    } else if (id !== selected) {
      const stack = step < 0 ? t.back : t.next;
      if (step) while (stack.length && stack.pop() !== id) {}
      else t.next = [];
      if (!preview) {
        const reverse = step < 0 ? t.next : t.back;
        reverse.push(selected);
        if (reverse.length > 100) reverse.shift();
      }
      t.direction = step || 1;
    }
    setActive(e.col.id);
    pick(id);
    setClosed((old) => {
      let next = new Set(old);
      for (const n of e.path) next.delete(n.id);
      return next;
    });
    if (mobile) {
      if (!history.state?.oliva) history.pushState({ oliva: id }, "");
      else history.replaceState({ oliva: id }, "");
    }
    if (modal?.kind === "search") reveal(id);
  }
  function closePanel() {
    setPreview(null);
    returnFocus.current = canvas.current?.querySelector(".chosen .node-name");
    finish();
    pick(null);
    if (history.state?.oliva) history.back();
  }
  useLayoutEffect(() => {
    const control = isPanel
      ? preview
        ? titleInput.current
        : panel.current
      : returnFocus.current;
    if (!isPanel || !document.activeElement.closest(".item-nav,.item-tabs"))
      control?.focus({ preventScroll: true });
    returnFocus.current = null;
  }, [isPanel, selected]);
  useEffect(() => {
    const back = () => {
      setGallery(false);
      setPreview(null);
      setModal(null);
      pick(null);
    };
    window.addEventListener("popstate", back);
    if (mobile && initial.selected && !history.state?.oliva)
      history.pushState({ oliva: initial.selected }, "");
    if (!initial.selected && history.state?.oliva) emptyRoute();
    return () => window.removeEventListener("popstate", back);
  }, []);
  useLayoutEffect(() => {
    const board = canvas.current;
    if (mobile || !board) return;
    return attachBoardScroll(board, loadPosition(boardKey), focusColumn, didDrag);
  }, [mobile]);
  useLayoutEffect(() => {
    let live = true;
    document.title = (item?.title || book.name) + " · Oliva";
    if (
      preview ||
      tabs.length !== visibleTabs.length ||
      tabs.some((id, i) => visibleTabs[i] !== id)
    )
      return;
    if (firstLoad.current) {
      firstLoad.current = false;
      return;
    }
    if (!initial.blocked) {
      setStatus("Salvando");
      persist(session.current,{
        book,
        active: activeCol.id,
        selected: isPanel ? selected : null,
        closed: [...closed],
        tabs: visibleTabs,
      }, typingBook.current === book && book !== session.current.book)
        .then(() => {
          if (!live) return;
          setSaveFailed(false);
          setStatus("Salvo");
        })
        .catch(() => {
          if (!live) return;
          setSaveFailed(true);
          setStatus("Não salvo");
        });
    }
    return () => {
      live = false;
    };
  }, [book, active, selected, closed, tabs, retrySave]);
  function snapshot() {
    return preview?.before ?? { book, selected, active, closed, spot, tabs };
  }
  function commit(b, group = null) {
    if(!agent.matches(b)){finish();notify('Conclua a revisão antes de alterar essa coluna.');return false}
    setPreview(null);
    if (!initial.blocked) setStatus("Salvando");
    const now = Date.now();
    if (
      !group ||
      group !== last.current.group ||
      now - last.current.time > 1300
    ) {
      past.current = [...past.current.slice(-39), snapshot()];
    }
    last.current = { time: now, group };
    future.current = [];
    setBook(b);
    finish();
    return true;
  }
  function change(fn, group = null) {
    const b = draft(book);
    fn(walk(b.cols), b);
    return commit(b, group)?b:book;
  }
  function historyStep(redo = false) {
    const from = redo ? future : past,
      to = redo ? past : future;
    if (!from.current.length) return;
    if(!agent.matches(from.current.at(-1).book)||agent.locked(walk(from.current.at(-1).book.cols).get(from.current.at(-1).selected)?.col.id))return notify('Conclua a tarefa antes de alterar essa coluna.');
    setPreview(null);
    const snap = from.current.pop();
    to.current.push(snapshot());
    last.current = {};
    batch.clear();
    setBook(snap.book);
    setClosed(snap.closed);
    setActive(snap.active);
    focusColumn(snap.spot ?? null);
    if (snap.tabs) setTabs(snap.tabs);
    pick(snap.selected);
    finish();
    refresh((v) => v + 1);
    if (mobile && snap.selected && !history.state?.oliva)
      history.pushState({ oliva: snap.selected }, "");
    if (snap.selected) reveal(snap.selected);
    else if (history.state?.oliva) emptyRoute();
    notify(redo ? "Alteração refeita" : "Alteração desfeita");
  }
  function toggle(id) {
    setClosed((old) => {
      const c = new Set(old);
      if (c.has(id)) c.delete(id);
      else c.add(id);
      return disclosureState(c);
    });
  }
  function toggleAll(list, expand, animate = true) {
    const next = new Set(closed);
    for (const n of list) expand ? next.delete(n.id) : next.add(n.id);
    setClosed(animate ? disclosureState(next) : next);
  }
  function createCol(title, items = [], edit = false, emoji = suggestEmoji(title, book.cols)) {
    batch.clear();
    const c = column(title, items, emoji);
    change((_, b) => b.cols.push(c), "column-" + c.id);
    editColumn(edit ? c.id : null);
    showCol(c.id);
  }
  function duplicate(id) {
    const n = index.get(id),
      clone = copy(n.item);
    itemMotion([clone]);
    const folds = new Set(closed);
    function copyFolds(source, target) {
      if (closed.has(source.id)) folds.add(target.id);
      source.items.forEach((child, i) => copyFolds(child, target.items[i]));
    }
    copyFolds(n.item, clone);
    if (folds.size !== closed.size) setClosed(folds);
    change((map) => {
      const r = map.get(id),
        list = r.parent.items;
      list.splice(list.indexOf(r.item) + 1, 0, clone);
    });
    notify("Item duplicado", true, true);
  }
  function remove(id) {
    const target = index.get(id);
    if (target.parent) itemMotion([], id);
    const b = change((map, b) => {
      const r = map.get(id),
        list = r.parent?.items || b.cols;
      list.splice(list.indexOf(r.item), 1);
    });
    const map = walk(b.cols);
    if (!map.has(selected)) {
      pick(null);
      if (history.state?.oliva) emptyRoute();
    }
    if (!map.has(active)) setActive(b.cols[0].id);
    notify(target.parent ? "Item excluído" : "Coluna excluída", true);
  }
  function reorderColumn(id, target) {
    if([id,target].some(k=>!index.has(k)||agent.locked(k)))return notify("Coluna indisponível para mover.");
    change((map, b) => {
      const [column] = b.cols.splice(map.get(id).order, 1);
      b.cols.splice(map.get(target).order, 0, column);
    });
    showCol(id, "nearest");
  }
  function moveTo(id, target, pos) {
    if([id,target].some(k=>agent.locked(index.get(k)?.col.id)))return notify("Coluna reservada para a IA.");
    if (!isPanel && batch.marked.has(id) && batch.list.length > 1)
      return batch.moveGroup(id, target, pos);
    const b = draft(book);
    if (!move(b.cols, id, target, pos)) {
      notify("Esse destino faz parte do próprio item.");
      return;
    }
    const map = walk(b.cols);
    if (stats(map.get(id).item).depth + map.get(id).path.length > 150) {
      notify("A hierarquia ficou longa demais.");
      return;
    }
    commit(b);
    const moved = map.get(id);
    setActive(moved.col.id);
    toggleAll(moved.path, true, false);
    if (matchMedia("(prefers-reduced-motion:no-preference)").matches)
      requestAnimationFrame(() =>
        document
          .querySelector('.scroll-tree [data-node="' + CSS.escape(id) + '"]')
          ?.animate(
            [
              { backgroundColor: "light-dark(#e5ebcf,#465236)" },
              { backgroundColor: "transparent" },
            ],
            { duration: 200, easing: "ease-out" },
          ),
      );
    reveal(id);
    notify("Item movido", true, true);
  }
  function shortcut(e, n) {
    const k = e.key,
      r = index.get(n.id);
    if (k === "F2") {
      e.preventDefault();
      dialog({ kind: "rename", id: n.id });
    }
    if (k === "Insert") {
      e.preventDefault();
      add(n.id);
    }
    if (!e.altKey && (k === "ArrowLeft" || k === "ArrowRight")) {
      e.preventDefault();
      if (n.items.length && closed.has(n.id) === (k === "ArrowRight"))
        toggle(n.id);
      else if (k === "ArrowLeft")
        document
          .querySelector('[data-node="' + r.parent.id + '"] .node-name')
          ?.focus();
    }
    if (k === "ArrowUp" || k === "ArrowDown") {
      e.preventDefault();
      const list = Array.from(
        e.currentTarget.closest(".tree").querySelectorAll(".node-name"),
      );
      list[list.indexOf(e.currentTarget) + (k === "ArrowUp" ? -1 : 1)]?.focus();
    }
  }
  useEffect(() => {
    const key = (e) => {
      if (e.defaultPrevented || e.isComposing) return;
      if (
        !modal &&
        isPanel &&
        e.altKey &&
        ["ArrowLeft", "ArrowRight"].includes(e.key) &&
        !e.target.closest('input,textarea,[contenteditable="true"]')
      ) {
        e.preventDefault();
        navigate(e.key === "ArrowLeft" ? -1 : 1);
        return;
      }
      if (!modal && panelOpen && e.key === "Escape") {
        e.preventDefault();
        if (writing) return toggleWriting();
        dismiss();
        return;
      }
      if (!modal && panelOpen && e.key === "Tab") {
        const controls = [
          ...panel.current.querySelectorAll(
            'button:enabled, [href], input:enabled, [contenteditable="true"], [tabindex="0"]',
          ),
        ].filter((node) => node.getClientRects().length && node.tabIndex >= 0);
        const first = controls[0],
          last = controls.at(-1);
        if (
          e.target === panel.current ||
          e.target === (e.shiftKey ? first : last) ||
          !panel.current.contains(e.target)
        ) {
          e.preventDefault();
          (e.shiftKey ? last : first)?.focus();
          return;
        }
      }
      if (modal?.anchor && modal.id && e.key === "F2") {
        e.preventDefault();
        dialog({ kind: "rename", id: modal.id });
        return;
      }
      if (
        modal ||
        e.target.closest('input,textarea,select,[contenteditable="true"]')
      )
        return;
      if (gallery) return;
      if (!isPanel && batch.handle(e)) {
        e.preventDefault();
        return;
      }
      if (!panelOpen && !editingColumn && !installing &&
          !document.querySelector(".is-moving") && columns.handle(e,spot)) {
        e.preventDefault();
        return;
      }
      const cmd = e.ctrlKey || e.metaKey;
      if (cmd && e.key.toLowerCase() === "k") {
        e.preventDefault();
        search();
      }
      if (cmd && ["z", "y"].includes(e.key.toLowerCase())) {
        e.preventDefault();
        historyStep(e.shiftKey || e.key.toLowerCase() === "y");
      }
      if (!cmd && !e.altKey && e.key.toLowerCase() === "n") {
        e.preventDefault();
        add(isPanel ? selected : activeCol.id);
      }
    };
    document.addEventListener("keydown", key);
    return () => document.removeEventListener("keydown", key);
  });
  function exportSpace() {
    downloadBackup(book);
    if (!["import", "reset", "unsaved"].includes(modal?.kind)) finish();
  }
  async function readImport(file, fromGuide = false) {
    const b = readBackup(await file.text());
    for (let { item } of walk(b.cols).values()) validateNote(item.note);
    offer(b);
    dialog({ kind: "import", fromGuide });
  }
  async function importSpace(file) {
    if (!file) return;
    try {
      await readImport(file);
    } catch {
      finish();
      notify("Não foi possível ler este backup do Oliva.");
    }
  }
  function exitGuide() {
    finish();
    requestAnimationFrame(() => {
      if (document.activeElement === document.body)
        document.querySelector(".workspace-name")?.focus({ preventScroll: true });
    });
  }
  async function startGuidedSpace(name, col, guideFrom) {
    if (agent.busy()) throw Error("Conclua a tarefa de IA antes de criar um espaço.");
    try {
      await flush();
    } catch {
      throw Error("Salve as alterações do espaço atual antes de continuar.");
    }
    const sample = modal.firstRun ? initial : undefined;
    const state = await createSpace(name, col, sample);
    if (!sample) rememberBoard();
    setScreen({ guided: state, guideFrom });
  }
  function replace(b) {
    if(agent.busy()){finish();return notify('Conclua a tarefa antes de substituir o espaço.')}
    setTabs([]);
    positions.current.clear();
    batch.clear();
    batch.clip.current = [];
    columns.reset();
    commit(b);
    pick(null);
    setClosed(new Set());
    showCol(b.cols[0].id);
    offer(null);
    notify("Espaço atualizado", true);
  }
  function selectType(id, t) {
    change((map) => {
      map.get(id).item.type = t;
    });
  }
  function selectEmoji(id, emoji) {
    const value = emoji.trim();
    change((map) => {
      const col = map.get(id)?.item;
      if (!col) return;
      if (value) col.emoji = value;
      else delete col.emoji;
    });
  }
  function createType(t) {
    const { id } = modal;
    change((map, b) => {
      b.types.push(t);
      if (id) map.get(id).item.type = t.id;
    });
  }
  const api = {
    locked:agent.locked,
    nova,
    focusColumn,
    cutId:columns.cutId,
    spot,
    editingColumn,
    finishTitle(id, text) {
      editColumn(null);
      const name = text.trim();
      if (name && name !== index.get(id)?.item.title && index.has(id))
        change((map) => {
          const col = map.get(id).item;
          col.title = name;
          col.emoji = suggestEmoji(name, book.cols.filter(c => c.id !== id));
        }, "column-" + id);
    },
    batch,
    templates: book.templates || [],
    applyTemplate(t) {
      createCol(t.title, materialize(t.items), false, t.emoji);
    },
    pin,
    didDrag,
    add,
    closed,
    menuButton,
    catalog,
    open,
    selected,
    toggle,
    dialog,
    index,
    columnCount: book.cols.length,
    reorderColumn,
    mobile,
    shortcut,
    move: moveTo,
    toggleAll,
  };
  const canUndo = !!past.current.length,
    canRedo = !!future.current.length;
  const undoButtons = (
    <div className="undo">
      <IconButton
        label="Desfazer"
        icon={ArrowUturnLeftIcon}
        disabled={!canUndo}
        onClick={() => historyStep()}
      />
      <IconButton
        label="Refazer"
        icon={ArrowUturnRightIcon}
        disabled={!canRedo}
        onClick={() => historyStep(true)}
      />
    </div>
  );
  const failed = status !== "Salvo" && status !== "Salvando";
  function renderModal() {
    if (!modal) return null;
    const id = modal.id,
      target = current?.item;
    const colMode = modal.kind === "col";
    const floating = !!modal.anchor;
    const role = floating ? "menuitem" : undefined;
    const field = (title, value, submit, ok, placeholder) => (
      <Field
        title={title}
        value={value}
        submit={submit}
        close={finish}
        ok={ok}
        placeholder={placeholder}
      />
    );
    switch (modal.kind) {
      case "unsaved":
        return (
          <Sheet title="Alterações sem salvar" close={finish}>
            <p>
              Não foi possível salvar “{book.name}”. Exporte um backup antes de
              sair para guardar as alterações desta janela.
            </p>
            <button className="confirm" onClick={exportSpace}>
              <ArrowDownTrayIcon />Exportar backup
            </button>
            <div className="inline">
              <ActionButton onClick={finish}>Cancelar</ActionButton>
              <button
                className="confirm red"
                onClick={() => {
                  discardChanges.current = true;
                  window.close();
                }}
              >
                Sair sem salvar
              </button>
            </div>
          </Sheet>
        );
      case "welcome":
        return (
          <Onboarding firstRun={modal.firstRun} mobile={mobile}
            close={exitGuide} restore={file => readImport(file, true)}
            showBoard={from => dialog({ kind: "boardGuide", from })}
            create={startGuidedSpace} />
        );
      case "boardGuide": {
        const first = activeCol.items[0];
        return (
          <BoardGuide col={activeCol} mobile={mobile} close={exitGuide} from={modal.from}
            start={() => {
              if (first) {
                open(first.id);
                setHintId(first.id);
              } else {
                finish();
                setHintId(add(activeCol.id));
              }
            }} />
        );
      }
      case "updates": {
        const reason = job ? "Conclua a tarefa de IA." : preview || editingColumn ? "Conclua a edição." :
          status!=="Salvo" ? (failed ? "Há alterações sem salvar." : "Salvando…") : "";
        const activeVersion =
          release?.version ||
          (busyDownload ? updateProgress?.version : "") ||
          release?.current;
        const rawNotes = release?.notes || updateProgress?.notes || "";
        const noteItems = parseReleaseNotes(rawNotes);
        const notesUrl = safeURL(release?.url || updateProgress?.url || "");
        const percent = Math.max(
          0,
          Math.min(100, Number(updateProgress?.percent) || 0),
        );
        const closeUpdates = () => {
          if (!installing) finish();
        };
        return <ActionMenu role="dialog" title="Atualizações" anchor={modal.anchor} close={closeUpdates}>
          <div className="release-menu">
            <div className="release-heading">
              <h2>Oliva {activeVersion}</h2>
              <IconButton label="Fechar atualizações" icon={XMarkIcon} disabled={installing} onClick={closeUpdates} />
            </div>
            <div role="status">
              {(release?.source || updateProgress?.source) && (
                <small>{release?.source || updateProgress?.source}</small>
              )}
              <small>
                {installing
                  ? "Reiniciando para instalar…"
                  : installError ||
                    (downloading
                      ? "Baixando versão " + updateProgress.version + "…"
                      : verifying
                        ? "Verificando assinatura e integridade…"
                        : checking
                          ? "Verificando atualizações…"
                          : release?.version
                            ? reason ||
                              (release.automatic
                                ? "Pronta para instalar agora ou na próxima abertura."
                                : "O app vai reiniciar.")
                            : release?.error ||
                              "Você já está na versão mais recente.")}
              </small>
            </div>
            {busyDownload && (
              <div className="release-progress">
                <div className="release-progress-meta">
                  <span>
                    {verifying
                      ? "Validando arquivo…"
                      : updateProgress.total
                        ? formatSize(updateProgress.received) +
                          " de " +
                          formatSize(updateProgress.total)
                        : "Baixando…"}
                  </span>
                  <strong>{percent}%</strong>
                </div>
                <progress
                  className="release-progress-bar"
                  max={100}
                  value={percent}
                  aria-label="Progresso do download da atualização"
                />
              </div>
            )}
            {noteItems.length > 0 && (
              <section className="release-notes" aria-label="Notas da versão" tabIndex={0}>
                <h3>Novidades</h3>
                <ul>
                  {noteItems.map((entry, i) => (
                    <li
                      key={i}
                      className={entry.kind === "heading" ? "note-heading" : undefined}
                    >
                      {entry.text}
                    </li>
                  ))}
                </ul>
                {notesUrl && (
                  <a
                    className="release-link"
                    href={notesUrl}
                    target="_blank"
                    rel="noreferrer"
                  >
                    Ver notas completas no GitHub
                    <ArrowUpRightIcon aria-hidden="true" />
                  </a>
                )}
              </section>
            )}
            {release?.version && (
              <button
                type="button"
                className="ai-primary"
                disabled={!!reason || installing || checking || busyDownload}
                onClick={updateNow}
              >
                <ArrowDownTrayIcon />
                {installing ? "Instalando…" : "Reiniciar e atualizar"}
              </button>
            )}
            {!installing && <>
              <Choice icon={ArrowPathIcon} disabled={checking || busyDownload} action={()=>{setInstallError("");checkRelease("refresh")}}>Verificar agora</Choice>
              {release?.source==="Pasta local" && <Choice icon={ArrowDownTrayIcon} disabled={checking || busyDownload} action={()=>{setInstallError("");checkRelease("github")}}>Usar GitHub Releases</Choice>}
              <Choice icon={ViewColumnsIcon} disabled={checking || busyDownload} action={()=>{setInstallError("");checkRelease("choose")}}>Escolher pasta</Choice>
            </>}
          </div>
        </ActionMenu>
      }
      case "space":
        return (
          <Sheet title={book.name} close={finish}>
            {initial.id && <Choice icon={RectangleStackIcon} action={leaveBoard} disabled={leaving}>
              {leaving ? "Abrindo espaços…" : "Espaços"}
            </Choice>}
            {mobile && (canUndo || canRedo) && (
              <div className="space-history">
                <Choice icon={ArrowUturnLeftIcon} disabled={!canUndo} action={() => historyStep()}>Desfazer</Choice>
                <Choice icon={ArrowUturnRightIcon} disabled={!canRedo} action={() => historyStep(true)}>Refazer</Choice>
              </div>
            )}
            <Choice
              icon={PencilSquareIcon}
              action={() => dialog({ kind: "workspaceName" })}
            >
              Renomear espaço
            </Choice>
            <Choice
              icon={ViewColumnsIcon}
              action={() => dialog({ kind: "columns" })}
            >
              Gerenciar colunas
            </Choice>
            <Choice icon={TagIcon} action={() => dialog({ kind: "custom" })}>
              Criar tipo
            </Choice>
            <Choice icon={dark ? SunIcon : MoonIcon} action={toggleTheme}>
              {dark ? "Tema claro" : "Tema escuro"}
            </Choice>
            <Choice icon={AcademicCapIcon} action={() => dialog({ kind: "welcome" })}>
              Guia do Oliva
            </Choice>
            {updates && <Choice icon={ArrowDownTrayIcon} action={()=>openUpdates()}
              caption={release?.version ? "Versão "+release.version+" disponível" : release?.current && "Oliva "+release.current}>Atualizações</Choice>}
            <hr />
            <Choice icon={ArrowDownTrayIcon} action={exportSpace}>
              Exportar backup
            </Choice>
            <Choice
              icon={ArrowUpTrayIcon}
              action={() => upload.current.click()}
            >
              Importar backup
            </Choice>
            <Choice
              icon={DocumentPlusIcon}
              action={() => dialog({ kind: "reset" })}
            >
              Começar em branco
            </Choice>
            {mobile && message}
            <div className="info">
              <InformationCircleIcon />
              <span>
                Os dados ficam {window.olivaDesktop?'neste computador':'neste navegador'}. Exporte um backup antes de
                trocar de dispositivo ou limpar os dados.
              </span>
            </div>
            {!mobile && (
              <p className="muted">
                Clique duas vezes em um item ou pressione Enter para ver os detalhes. Use o botão direito para
                abrir o menu. Arraste o item ou o título da coluna para mover.
                Esc cancela o arraste. Use N para criar, Ctrl K para buscar, F2
                para renomear e Insert para adicionar um subitem.
              </p>
            )}
          </Sheet>
        );
      case "workspaceName":
        return field("Renomear espaço", book.name, (title) =>
          change((m, b) => {
            b.name = title;
          }),
        );
      case "saveTemplate":
        return field(
          "Salvar como modelo",
          target.title,
          (title) => {
            change((m, b) => {
              b.templates = [
                ...(b.templates || []),
                {
                  id: uid(),
                  title,
                  items: structure(target.items),
                  ...(target.emoji ? { emoji: target.emoji } : {}),
                },
              ];
            });
            notify("Modelo salvo", true);
          },
          "Salvar",
        );
      case "renameTemplate":
        return field("Renomear modelo", modal.template.title, (title) =>
          change((m, b) => {
            b.templates = b.templates.map((t) =>
              t.id === modal.template.id ? { ...t, title } : t,
            );
          }),
        );
      case "deleteTemplate":
        return (
          <Sheet title="Excluir modelo" close={finish}>
            <p>
              Excluir “{modal.template.title}”? As colunas existentes serão
              mantidas.
            </p>
            <button
              className="confirm red"
              onClick={() =>
                change((m, b) => {
                  b.templates = b.templates.filter(
                    (t) => t.id !== modal.template.id,
                  );
                })
              }
            >
              Excluir
            </button>
          </Sheet>
        );
      case "rename":
        return field(
          current.parent ? "Renomear item" : "Renomear coluna",
          target.title,
          (title) =>
            change((m) => {
              m.get(id).item.title = title;
            }),
        );
      case "columns":
        return (
          <Sheet title="Colunas" close={finish}>
            {book.cols.map((c) => (
              <ColumnRow key={c.id} col={c} api={api}>
                <Choice
                  data-emoji={c.emoji || undefined}
                  aria-current={c.id === activeCol.id ? "true" : undefined}
                  action={() => {
                    finish();
                    showCol(c.id);
                  }}
                  after={c.id === activeCol.id ? <CheckIcon /> : null}
                >
                  {c.title}
                </Choice>
                <span className="col-meta" aria-hidden="true">
                  {stats(c).count}
                </span>
                <IconButton
                  icon={EllipsisHorizontalIcon}
                  label={"Gerenciar " + c.title}
                  disabled={agent.locked(c.id)}
                  {...menuButton("col", c.id, "manage")}
                />
              </ColumnRow>
            ))}
          </Sheet>
        );
      case "deleteBatch": {
        const count = modal.keys.reduce(
          (a, k) => a + 1 + stats(index.get(k).item).count,
          0,
        );
        return (
          <Sheet title="Confirmar exclusão" close={finish}>
            <p>
              Excluir{" "}
              {count === 1
                ? "este item"
                : count + " itens, incluindo os subitens"}
              ?
            </p>
            <button
              className="confirm red"
              onClick={() => batch.remove(modal.keys)}
            >
              Excluir
            </button>
          </Sheet>
        );
      }
      case "replaceColumn":
        return (
          <Sheet title="Substituir conteúdo?" close={finish}>
            <p>Os itens, notas e anexos de “{target.title}” serão substituídos por uma cópia do conteúdo de “{columns.source.title}”. O nome e a posição da coluna serão mantidos.</p>
            <div className="inline">
              <ActionButton onClick={finish}>Cancelar</ActionButton>
              <button ref={smoothCorners} className="confirm red"
                onClick={()=>columns.run("replace",id,true)}>Substituir conteúdo</button>
            </div>
          </Sheet>
        );
      case "noteActions":
        return (
          <Sheet title={target.title} close={finish}>
            <Choice icon={ChevronLeftIcon} disabled={!destination(-1)} action={() => navigate(-1)}>
              Item anterior
            </Choice>
            <Choice icon={ChevronRightIcon} disabled={!destination(1)} action={() => navigate(1)}>
              Próximo item
            </Choice>
            <hr />
            <Choice icon={DocumentDuplicateIcon} action={() => duplicate(id)}>Duplicar item</Choice>
            <Choice icon={TrashIcon} danger action={() => dialog({ kind: "delete", id })}>
              Excluir item
            </Choice>
          </Sheet>
        );
      case "col":
      case "item":
        if (
          !colMode &&
          !isPanel &&
          batch.marked.has(id) &&
          batch.list.length > 1
        )
          return (
            <ActionMenu
              title={batch.list.length + " selecionados"}
              anchor={modal.anchor}
              close={finish}
            >
              <Choice
                role={role}
                icon={ClipboardDocumentIcon}
                action={() => batch.copyItems(id)}
              >
                Copiar
              </Choice>
              <Choice
                role={role}
                icon={DocumentDuplicateIcon}
                action={() => batch.duplicate(id)}
              >
                Duplicar
              </Choice>
              <hr />
              <Choice
                role={role}
                danger
                icon={TrashIcon}
                action={() => batch.askDelete(id)}
              >
                Excluir
              </Choice>
            </ActionMenu>
          );
        return (
          <ActionMenu title={target.title} anchor={modal.anchor} close={finish}>
            {floating && !colMode && modal.anchor.source !== "panel" && (
              <Choice
                role={role}
                icon={ViewColumnsIcon}
                action={() => open(id)}
                after={<kbd aria-hidden="true">Enter</kbd>}
              >
                Abrir detalhes
              </Choice>
            )}
            <Choice role={role} icon={PlusIcon} action={() => add(id)}>
              {colMode ? "Adicionar item" : "Adicionar subitem"}
            </Choice>
            {mobile && !colMode && (
              <Choice icon={BookmarkIcon} action={(ev) => {
                finish();
                pin(id, ev.detail);
              }}>
                {target.pinned ? "Desafixar" : "Fixar"}
              </Choice>
            )}
            <Choice
              role={role}
              icon={PencilSquareIcon}
              action={() => dialog({ kind: "rename", id })}
              after={
                floating && !colMode ? <kbd aria-hidden="true">F2</kbd> : null
              }
            >
              Renomear
            </Choice>
            {!colMode && (
              <Choice
                role={role}
                icon={TagIcon}
                action={(ev) => {
                  const trigger =
                    document.querySelector(
                      '.entry[data-node="' + CSS.escape(id) + '"] .row-type',
                    ) || ev.currentTarget;
                  dialog({
                    kind: "type",
                    id,
                    anchor: modal.anchor || {
                      source: "tree-icon",
                      trigger,
                      rect: trigger.getBoundingClientRect(),
                    },
                  });
                }}
              >
                Alterar tipo
              </Choice>
            )}
            {!colMode && <hr />}
            {colMode && target.items.length > 0 && (
              <Choice
                role={role}
                icon={RectangleStackIcon}
                action={() => dialog({ kind: "saveTemplate", id })}
              >
                Salvar como modelo
              </Choice>
            )}
            {!colMode && (
              <Choice
                role={role}
                icon={ClipboardDocumentIcon}
                action={() => batch.copyItems(id)}
              >
                Copiar
              </Choice>
            )}
            {!colMode && batch.clip.current.length > 0 && (
              <Choice
                role={role}
                icon={ClipboardIcon}
                action={() => batch.paste(id)}
              >
                Colar abaixo
              </Choice>
            )}
            {colMode ? <>
              <hr/>
              {[
                ["duplicate","Duplicar coluna",DocumentDuplicateIcon,"D"],
                ["copy","Copiar coluna",ClipboardDocumentIcon,"C"],
                ["cut","Recortar coluna",ScissorsIcon,"X"],
                ["paste","Colar à direita",ClipboardIcon,"V",!columns.available],
                ["replace","Substituir conteúdo",ArrowPathRoundedSquareIcon,"R",!columns.source],
              ].map(([action,label,icon,key,disabled])=>
                <Choice key={action} role={role} icon={icon} disabled={disabled}
                  action={()=>columns.run(action,id)}
                  after={floating && <kbd aria-hidden="true">Ctrl+{key}</kbd>}>
                  {label}
                </Choice>
              )}
            </> : <Choice role={role} icon={DocumentDuplicateIcon} action={()=>duplicate(id)}>
              Duplicar item
            </Choice>}
            <hr />
            <Choice
              role={role}
              danger
              icon={TrashIcon}
              disabled={colMode && book.cols.length === 1}
              action={() => dialog({ kind: "delete", id })}
            >
              {colMode ? "Excluir coluna" : "Excluir item"}
            </Choice>
            {colMode && book.cols.length === 1 && (
              <p className="muted">Mantenha pelo menos uma coluna.</p>
            )}
          </ActionMenu>
        );
      case "delete":
      case "reset":
      case "import": {
        const del = modal.kind === "delete",
          imp = modal.kind === "import",
          q = del ? stats(target).count : 0;
        const columns = imp ? pending.cols.length : 0;
        const items = imp ? walk(pending.cols).size - columns : 0;
        const cancel = modal.fromGuide
          ? () => { offer(null); dialog({ kind: "welcome", firstRun: true }); }
          : finish;
        const title = del ? "Confirmar exclusão" : imp ? "Importar backup?" : "Começar em branco?";
        const content = (
          <>
            <p id="confirmation-warning">
              {del
                ? "Excluir “" +
                  target.title +
                  "”" +
                  (q ? " e " + q + (q === 1 ? " subitem" : " subitens") : "") +
                  "?"
                : imp
                  ? `O backup “${pending.name}” substituirá o conteúdo de “${book.name}”.`
                  : "Todos os itens e colunas deste espaço serão removidos. Os tipos serão mantidos."}
            </p>
            {imp && <p className="muted">{columns} {columns === 1 ? "coluna" : "colunas"} · {items} {items === 1 ? "item" : "itens"}</p>}
            {!del && (
              <button ref={smoothCorners} type="button" className="bare" onClick={exportSpace}>
                <ArrowDownTrayIcon aria-hidden="true" />
                Exportar antes de continuar
              </button>
            )}
          </>
        );
        const actions = (
          <>
            <ActionButton onClick={cancel}>Cancelar</ActionButton>
            <button
              ref={smoothCorners}
              className={"confirm" + (!imp ? " red" : "")}
              onClick={() => del ? remove(id) : replace(imp ? pending : { ...book, cols: [column("Minha coluna")] })}
            >
              {del ? "Excluir" : imp ? "Importar" : "Limpar espaço"}
            </button>
          </>
        );
        return modal.fromGuide ? (
          <GuideSheet step={1} title={title} close={cancel} actions={actions}
            closeLabel="Cancelar importação" describedBy="confirmation-warning">
            {content}
          </GuideSheet>
        ) : (
          <Sheet title={title} close={cancel} describedBy="confirmation-warning">
            {content}
            <div className="inline">{actions}</div>
          </Sheet>
        );
      }
      case "colEmoji":
        return (
          <ActionMenu
            title={"Emoji · " + target.title}
            close={finish}
            anchor={modal.anchor}
          >
            <ColumnEmojiPicker
              current={target.emoji || ""}
              onSelect={(emoji) => selectEmoji(id, emoji)}
            />
          </ActionMenu>
        );
      case "type":
        return (
          <ActionMenu title="Tipo do item" close={finish} anchor={modal.anchor}>
            {book.types.map((t) => (
              <button
                ref={smoothCorners}
                className="choice"
                role="menuitemradio"
                aria-checked={t.id === target.type}
                tabIndex={-1}
                key={t.id}
                onClick={() => selectType(id, t.id)}
              >
                <Symbol type={t} />
                <span>{t.title}</span>
                {t.id === target.type && <CheckIcon />}
              </button>
            ))}
            <hr />
            <Choice
              role="menuitem"
              icon={PlusIcon}
              action={() => dialog({ kind: "custom", id })}
            >
              Criar tipo
            </Choice>
          </ActionMenu>
        );
      case "custom":
        return (
          <TypeForm types={book.types} submit={createType} close={finish} />
        );
      case "copy":
        return (
          <Search
            copying
            index={walk(savedBook.cols)}
            catalog={catalog}
            close={finish}
            select={(n) => replacePlaceholder([copy(n)])}
          />
        );
      case "search":
        return (
          <Search
            filtering={modal.filtering}
            history={recentSearches}
            index={index}
            catalog={catalog}
            close={finish}
            select={(n) => open(n.id)}
          />
        );
      case "link":
        return <LinkSheet data={modal} close={finish} />;
    }
  }
  const title = book.name;
  const statsNow = useMemo(()=>isPanel ? stats(item) : null,[isPanel,item?.items]);
  const writingButton = (
    <ActionButton variant="quiet" data-writing-toggle=""
      icon={writing ? ArrowsPointingInIcon : ArrowsPointingOutIcon}
      label={writing ? "Sair do modo de escrita" : "Modo de escrita"}
      onClick={toggleWriting}
    />
  );
  const type = catalog.get(item?.type);
  const saveAlert = saveFailed && (
    <div className="save-warning" role="alert">
      <button ref={smoothCorners} className="save-alert" onClick={exportSpace}>
        Alterações sem salvar. <span>Exportar backup</span>
      </button>
    </div>
  );
  const message = (
    <span role="status" className={"save " + (failed ? "failed" : "")}>
      {failed ? (
        <ExclamationCircleIcon />
      ) : !slowSave ? (
        <CheckCircleIcon />
      ) : (
        <ArrowPathIcon />
      )}
      <span>{status === "Salvando" && !slowSave ? "" : status}</span>
    </span>
  );
  const aiAction = (
    <AgentButton
      mobile={mobile}
      buttonRef={aiButton}
      agent={agent}
      onClick={() => {
        batch.clear();
        setGallery("ai");
      }}
    />
  );
  const newColumn = (
    <button
      type="button"
      className={mobile ? "add-column" : "return-models"}
      ref={launchButton}
      title="Nova coluna"
      aria-label="Nova coluna"
      aria-haspopup="dialog"
      onClick={() => {
        batch.clear();
        setGallery(true);
      }}
    >
      <PlusIcon aria-hidden="true" />
      <span>{mobile ? "Coluna" : "Nova coluna"}</span>
    </button>
  );
  return (
    <div
      onMouseDownCapture={panVertical}
      data-status={status}
      data-writing={writing || undefined}
      data-saving={slowSave || undefined}
      className={
        "oliva app" +
        (panelOpen ? " editing" : "") +
        (mobile ? " mobile" : " desktop")
      }
      style={{ "--panel": panelWidth + "px" }}
    >
      <div
        className="workspace"
        inert={leaving || installing || (mobile && panelOpen)}
        onPointerDownCapture={(e) => {
          didDrag.current = false;
          if (panelOpen && e.pointerType === "mouse") e.preventDefault();
        }}
        onContextMenuCapture={
          panelOpen
            ? (e) => {
                e.preventDefault();
                e.stopPropagation();
              }
            : undefined
        }
        onClickCapture={
          panelOpen
            ? (e) => {
                e.preventDefault();
                e.stopPropagation();
                if (!didDrag.current && e.detail < 2) dismiss();
              }
            : undefined
        }
      >
        {mobile && batch.list.length > 0 ? (
          <header className="topbar batch-bar">
            <IconButton
              icon={XMarkIcon}
              label="Encerrar seleção"
              onClick={batch.clear}
            />
            <strong aria-live="polite">
              {batch.list.length} {batch.list.length === 1 ? "item" : "itens"}
            </strong>
            <IconButton
              icon={ClipboardDocumentIcon}
              label="Copiar"
              onClick={() => batch.copyItems(batch.list[0])}
            />
            <IconButton
              icon={DocumentDuplicateIcon}
              label="Duplicar"
              onClick={() => batch.duplicate(batch.list[0])}
            />
            <IconButton
              icon={TrashIcon}
              label="Excluir"
              onClick={() => batch.askDelete(batch.list[0])}
            />
          </header>
        ) : (
          <header className="topbar">
            <div className="identity">
              {!mobile && <><Mark /><strong>Oliva</strong><i /></>}
              <button
                ref={smoothCorners}
                className="workspace-name"
                onClick={manage}
                aria-label={title + " · Opções do espaço"}
                aria-haspopup="dialog"
              >
                {mobile && <Mark />}
                <span>{title}</span>
                <ChevronDownIcon aria-hidden="true" />
              </button>
              {(release?.version || busyDownload) && (
                <button
                  className="release-badge"
                  data-downloading={busyDownload || undefined}
                  aria-label={
                    downloading
                      ? "Baixando " + (updateProgress.percent || 0) + "% da atualização"
                      : verifying
                        ? "Verificando atualização"
                        : "Atualizar para Oliva " + release.version
                  }
                  aria-haspopup="dialog"
                  aria-expanded={modal?.kind === "updates"}
                  title={
                    downloading
                      ? "Baixando Oliva " +
                        updateProgress.version +
                        " (" +
                        (updateProgress.percent || 0) +
                        "%)"
                      : verifying
                        ? "Verificando Oliva " + updateProgress.version
                        : "Oliva " + release.version + " disponível"
                  }
                  onClick={modal?.kind === "updates" ? finish : openUpdates}
                >
                  <ArrowDownTrayIcon />
                  <span>
                    {downloading
                      ? "Baixando " + (updateProgress.percent || 0) + "%"
                      : verifying
                        ? "Verificando…"
                        : "Atualizar"}
                  </span>
                </button>
              )}
            </div>
            {mobile ? newColumn : (
              <div className="actions">
                <button
                  ref={smoothCorners}
                  className="search"
                  aria-keyshortcuts="Control+k"
                  onClick={search}
                >
                  <MagnifyingGlassIcon />
                  <span>Buscar</span>
                  <kbd>Ctrl K</kbd>
                </button>
                <IconButton
                  label="Filtrar por tipo"
                  icon={FunnelIcon}
                  onClick={() => dialog({ kind: "search", filtering: true })}
                />
                {undoButtons}
              </div>
            )}
          </header>
        )}
        {!panelOpen && saveAlert}
        {!mobile && message}
        {mobile && (
          <MobileColumns columns={visibleCols} active={visibleActive} select={selectColumn} canvas={canvas} marker={marker} />
        )}
        <div
          className="board"
          {...(mobile && gestureProps)}
          onClick={(e) => {
            if (didDrag.current && e.detail) return;
            if (e.target === e.currentTarget) focusColumn(null);
            if (e.target.matches(".board,.scroll-tree,.tree")) batch.clear();
          }}
          ref={canvas}
          onScroll={(e) => {
            if (!mobile) savePosition(boardKey, Math.max(0,boardPosition(e.currentTarget)));
          }}
        >
          {visibleCols.map((col) =>
            !mobile || visibleActive === col ? (
              agent.locked(col.id)?<AgentColumn key={col.id} agent={agent} catalog={catalog}/>:<BoardColumn key={col.id} api={api} col={col} />
            ) : null,
          )}
        </div>
        {!mobile && (
          <input type="range" className="board-slider" aria-label="Rolagem horizontal do quadro" min="0" defaultValue="0" />
        )}
        {mobile && (
          <nav className="dock" aria-label="Ações do quadro">
            <div className="dock-bar">
              <button type="button" onClick={leaveBoard} disabled={leaving}
                aria-busy={leaving || undefined} aria-label="Todos os espaços">
                <RectangleStackIcon aria-hidden="true" />
                {leaving ? "Abrindo…" : "Espaços"}
              </button>
              <button type="button" aria-haspopup="dialog" onClick={() => dialog({ kind: "columns" })}>
                <ViewColumnsIcon aria-hidden="true" />
                Colunas
              </button>
              <button type="button" aria-haspopup="dialog" onClick={search}>
                <MagnifyingGlassIcon aria-hidden="true" />
                Buscar
              </button>
              {aiAction}
            </div>
            <button
              type="button"
              className="dock-add"
              aria-label="Novo item"
              title="Novo item"
              disabled={agent.locked(visibleActive.id)}
              onClick={() => add()}
            >
              <PlusIcon aria-hidden="true" />
            </button>
          </nav>
        )}
      </div>
      {!mobile && !panelOpen && !modal && visibleCols.length > 1 && (
        <BoardNavigation canvas={canvas} count={visibleCols.length} />
      )}
      {!mobile && !panelOpen && !modal && (
        <>{aiAction}{newColumn}</>
      )}
      <Drawer close={dismiss}>
        {gallery==='ai'? <AgentGuide panel={panel} close={closeTemplates} agent={agent} saveAlert={saveAlert}/>:gallery ? (
          <aside
            className="detail template-drawer"
            ref={panel}
            role="dialog"
            aria-modal="true"
            tabIndex={-1}
            aria-label="Nova coluna"
          >
            <header className="path">
              <h2>Nova coluna</h2>
              <IconButton
                label="Fechar painel"
                icon={XMarkIcon}
                onClick={closeTemplates}
              />
            </header>
            {saveAlert}
            <div className="details-scroll">
              <ColumnTemplates api={api} />
            </div>
          </aside>
        ) : (
          isPanel && (
            <aside
              className="detail"
              ref={panel}
              role="dialog"
              aria-modal="true"
              tabIndex={-1}
              aria-label="Detalhes do item"
            >
              {saveAlert}
              {!mobile && (
                <div
                  className="resize"
                  title="Arraste para ajustar a largura do painel"
                  onPointerDown={(e) => {
                    e.currentTarget.setPointerCapture(e.pointerId);
                  }}
                  onPointerMove={(e) => {
                    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                      let x = Math.min(
                        580,
                        Math.max(360, window.innerWidth - e.clientX),
                      );
                      width(x);
                      savePosition("width", x);
                    }
                  }}
                />
              )}
              <header className="path">
                {mobile && (
                  <IconButton
                    icon={ChevronLeftIcon}
                    label="Voltar"
                    onClick={closePanel}
                  />
                )}
                {!preview && !mobile && (
                  <nav aria-label="Navegação de itens" className="item-nav">
                    <IconButton
                      icon={ChevronLeftIcon}
                      label="Item anterior"
                      disabled={!destination(-1)}
                      onClick={() => navigate(-1)}
                    />
                    <IconButton
                      icon={ChevronRightIcon}
                      label="Próximo item"
                      disabled={!destination(1)}
                      onClick={() => navigate(1)}
                    />
                  </nav>
                )}
                <div className="crumbs">
                  {entry.path.slice(mobile ? -1 : -2).map((parent, i) => (
                    <React.Fragment key={parent.id}>
                      {i > 0 && <ChevronRightIcon />}
                      <button
                        ref={smoothCorners}
                        data-emoji={parent.emoji || undefined}
                        onClick={() =>
                          parent === entry.col ? closePanel() : open(parent.id)
                        }
                      >
                        {parent.title}
                      </button>
                    </React.Fragment>
                  ))}
                </div>
                {writingButton}
                {preview ? (
                  <IconButton
                    icon={DocumentDuplicateIcon}
                    label="Copiar existente"
                    onClick={() => dialog({ kind: "copy" })}
                  />
                ) : mobile ? (
                  <IconButton
                    icon={EllipsisHorizontalIcon}
                    label="Opções do item"
                    aria-haspopup="dialog"
                    onClick={() => dialog({ kind: "noteActions", id: item.id })}
                  />
                ) : (
                  <>
                    <IconButton
                      icon={DocumentDuplicateIcon}
                      label="Duplicar item"
                      onClick={() => duplicate(item.id)}
                    />
                    <IconButton
                      icon={TrashIcon}
                      label="Excluir item"
                      onClick={() => dialog({ kind: "delete", id: item.id })}
                    />
                  </>
                )}
                {!mobile && (
                  <IconButton
                    icon={XMarkIcon}
                    label="Fechar painel"
                    onClick={closePanel}
                  />
                )}
              </header>
              <ItemTabs
                ids={visibleTabs}
                reorder={setTabs}
                index={index}
                selected={selected}
                activate={activateTab}
                close={closeTab}
                search={search}
              />
              <div
                className="details-scroll"
                id="current-item"
                role="tabpanel"
                aria-labelledby={"open-" + item.id}
                ref={restoreTabScroll}
                onScroll={(e) =>
                  positions.current.set(item.id, e.currentTarget.scrollTop)
                }
                data-direction={trail.current.direction}
                key={item.id}
              >
                <section className="who">
                  <button
                    className={"type-trigger " + type.color}
                    ref={smoothCorners}
                    aria-label={"Alterar tipo · " + type.title}
                    title={"Alterar tipo · " + type.title}
                    {...menuButton("type", item.id, "panel-icon")}
                  >
                    <Symbol type={type} avatar={false} />
                  </button>
                  <h1>
                    <textarea
                      rows={1}
                      key={epoch}
                      ref={titleInput}
                      aria-label="Nome do item"
                      placeholder="Sem título"
                      defaultValue={
                        item.title === "Sem título" ? "" : item.title
                      }
                      onChange={(e) => {
                        const title = e.target.value.trim() || "Sem título";
                        if (title !== item.title)
                          change((map) => {
                            map.get(item.id).item.title = title;
                          }, "title-" + item.id);
                      }}
                      onBlur={(e) => {
                        e.target.value =
                          item.title === "Sem título" ? "" : item.title;
                      }}
                      onPaste={(e) => {
                        const text = e.clipboardData.getData("text/plain");
                        if (!text.includes("\n")) return;
                        e.preventDefault();
                        if (preview)
                          replacePlaceholder(outline(text, item.type));
                        else
                          document.execCommand(
                            "insertText",
                            false,
                            text.replace(/\s*\r?\n\s*/g, " "),
                          );
                      }}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" && !e.nativeEvent.isComposing) {
                          e.preventDefault();
                          panel.current.querySelector(".ProseMirror")?.focus();
                        }
                      }}
                    />
                  </h1>
                </section>
                {hintId === item.id && (
                  <EditorHint close={() => {
                    setHintId(null);
                    panel.current?.querySelector(".ProseMirror")?.focus();
                  }} />
                )}
                <NoteEditor
                  key={item.id + ":" + epoch}
                  cursors={cursors.current}
                  item={item}
                  dialog={dialog}
                  notify={notify}
                  onEdit={(doc) => {
                    const next = editNote(book, entry, doc);
                    typingBook.current = next;
                    commit(next, "note-" + item.id);
                  }}
                  onFile={(f, i) =>
                    change((map) => {
                      let files = map.get(item.id).item.files;
                      if (f) files.push(f);
                      else files.splice(i, 1);
                    })
                  }
                />
                {item.items.length > 0 && (
                  <div className="structure">
                    <Structure
                      diagram={
                        <BranchMap
                          item={item}
                          total={statsNow.count}
                          open={open}
                        />
                      }
                    >
                      {item.items.map((n) => (
                        <PanelRow key={n.id} n={n} api={api} />
                      ))}
                    </Structure>
                  </div>
                )}
              </div>
              {!mobile && (
                <footer className="item-footer">
                  <button
                    ref={smoothCorners}
                    className="add-child"
                    onClick={() => add(item.id)}
                  >
                    <PlusIcon />
                    Novo
                  </button>
                </footer>
              )}
              {mobile && (
                <footer className="mobile-detail">
                  <button
                    ref={smoothCorners}
                    className="bare"
                    onClick={() => add(item.id)}
                  >
                    <PlusIcon />
                    Novo
                  </button>
                  {undoButtons}
                  <button
                    ref={smoothCorners}
                    className="done"
                    onClick={closePanel}
                  >
                    Concluir
                  </button>
                </footer>
              )}
            </aside>
          )
        )}
      </Drawer>
      {modal && (
        <React.Fragment key={modal.kind}>{renderModal()}</React.Fragment>
      )}
      {release?.version &&
        dismissedVersion !== release.version &&
        !busyDownload &&
        !saveFailed &&
        !panelOpen &&
        !batch.list.length &&
        !modal &&
        !toast && (
          <div
            ref={smoothCorners}
            className="update-banner"
            role="status"
            aria-live="polite"
          >
            <div className="update-banner-copy">
              <strong>Oliva {release.version} pronto</strong>
              <span>
                {installing
                  ? "Reiniciando para instalar…"
                  : installError ||
                    parseReleaseNotes(release.notes)[0]?.text ||
                    "Nova versão verificada e pronta para instalar."}
              </span>
            </div>
            <div className="update-banner-actions">
              <button
                type="button"
                className="update-banner-secondary"
                aria-haspopup="dialog"
                onClick={openUpdates}
              >
                Novidades
              </button>
              <button
                type="button"
                className="ai-primary"
                disabled={
                  installing ||
                  checking ||
                  !!job ||
                  !!preview ||
                  !!editingColumn ||
                  status !== "Salvo"
                }
                onClick={updateNow}
              >
                {installing ? "Instalando…" : "Reiniciar e atualizar"}
              </button>
              <button
                type="button"
                className="update-banner-close"
                aria-label="Dispensar aviso de atualização"
                onClick={() => setDismissedVersion(release.version)}
              >
                <XMarkIcon aria-hidden="true" />
              </button>
            </div>
          </div>
        )}
      {toast && !modal && (
        <div ref={smoothCorners} className="toast" role="status">
          {toast.message}
          {toast.undo && (
            <button onClick={() => historyStep()}>Desfazer</button>
          )}
        </div>
      )}
      <input
        hidden
        type="file"
        accept=".json,application/json"
        ref={upload}
        onChange={(e) => {
          importSpace(e.target.files[0]);
          e.target.value = "";
        }}
      />
    </div>
  );
}
function Oliva({data}){
  const mobile = useMobileLayout();
  useLayoutEffect(() => {
    function adjust() {
      document.documentElement.style.setProperty(
        "--vh",
        Math.round(window.visualViewport?.height || window.innerHeight) + "px",
      );
    }
    adjust();
    window.visualViewport?.addEventListener("resize", adjust);
    return () => window.visualViewport?.removeEventListener("resize", adjust);
  }, []);
  const [screen,setScreen]=useState(data);
  const histories=useRef(new Map()).current;
  if(screen.spaces)return <SpacesPage mobile={mobile} initial={screen.spaces} back={screen.back}
    onGuided={async (name, col, guideFrom) => setScreen({ guided: await createSpace(name, col), guideFrom })}
    forget={id=>histories.delete(id)}
    onOpen={state=>{
      if(histories.get(state.id)?.version!==state.version)histories.delete(state.id);
      setScreen(state);
    }}/>;
  const initial = screen.guided ?? screen;
  return <App mobile={mobile} key={initial.version} initial={initial} guideFrom={screen.guideFrom}
    sessionHistory={histories} setScreen={setScreen}/>;
}
const root=createRoot(document.getElementById("root"));
start().then(data=>root.render(<Oliva data={data}/>)).catch(()=>root.render(
  <div className="oliva app desktop"><div className="space-scroll space-empty">
    <h2>Não foi possível abrir seus espaços</h2><p>Confira o armazenamento disponível e tente novamente.</p>
    <button onClick={()=>location.reload()}>Tentar novamente</button>
  </div></div>));

function panVertical(e) {
  if (e.button !== 1 || e.target.closest("a, input, textarea, select")) return;
  const area = e.target.closest(".scroll-tree, .details-scroll, .sheet-scroll")
    || e.target.closest(".card")?.querySelector(".scroll-tree");
  if (!area || area.scrollHeight <= area.clientHeight) return;
  e.preventDefault();
  const controller = new AbortController();
  const options = { signal: controller.signal, capture: true };
  let y = e.clientY;
  area.classList.add("panning");
  function stop() {
    area.classList.remove("panning");
    controller.abort();
  }
  window.addEventListener("mousemove", (event) => {
    if (!(event.buttons & 4)) return stop();
    area.scrollTop += y - event.clientY;
    y = event.clientY;
  }, options);
  window.addEventListener("mouseup", (event) => {
    if (event.button === 1) stop();
  }, options);
  window.addEventListener("blur", stop, { signal: controller.signal });
}


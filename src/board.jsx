import { useBranchMotion } from "./motion";
import { smoothCorners } from "./corners";

import React, { useRef, useLayoutEffect } from "react";
import {
  PlusIcon,
  FunnelIcon,
  FolderPlusIcon,
  BookmarkIcon,
  ChevronRightIcon,
  EllipsisHorizontalIcon,
  ArrowsPointingInIcon,
  ArrowsPointingOutIcon,
  FaceSmileIcon,
} from "@heroicons/react/24/outline";
import { Symbol, IconButton } from "./ui";
import { TreeRow } from "./oliva";
import { savePosition, loadPosition } from "./storage";
import { useDrag } from "./move";
import { columnRows } from "./model";

function useScrollRef(key) {
  const ref = useRef();
  useLayoutEffect(() => {
    let node = ref.current;
    node.scrollTop = loadPosition(key);
  }, [key]);
  return { ref, onScroll: (e) => savePosition(key, e.currentTarget.scrollTop) };
}
function useItemRow(n, api, source) {
  const drag = useDrag(n, api);
  const menu = api.menuButton("item", n.id, source);
  const hold = useRef({}),
    tree = source === "row";
  function stop() {
    clearTimeout(hold.current.timer);
  }
  useLayoutEffect(() => stop, []);
  function open(e) {
    if (!tree) return api.open(n.id);
    if (hold.current.suppress) {
      hold.current.suppress = false;
      return;
    }
    if (api.mobile) {
      if (api.batch.list.length) api.batch.select(n.id, { ctrlKey: true });
      else api.open(n.id);
      return;
    }
    if (
      !e.detail ||
      (e.detail === 2 && !e.ctrlKey && !e.metaKey && !e.shiftKey)
    )
      return api.open(n.id);
    e.currentTarget
      .closest(".entry")
      ?.querySelector(".node-name")
      ?.focus({ preventScroll: true });
    api.batch.select(n.id, e);
  }

  return {
    rowProps: {
      ...drag,
      onPointerDown(e) {
        stop();
        hold.current = { x: e.clientX, y: e.clientY };
        if (
          tree &&
          api.mobile &&
          e.isPrimary &&
          e.pointerType === "touch" &&
          !e.target.closest(".row-type,.expand,.ol-action")
        ) {
          hold.current.timer = setTimeout(() => {
            hold.current.suppress = true;
            api.batch.select(n.id, { ctrlKey: true });
          }, 450);
        }
        drag.onPointerDown(e);
      },
      onPointerMove(e) {
        if (
          Math.hypot(e.clientX - hold.current.x, e.clientY - hold.current.y) > 8
        )
          stop();
        drag.onPointerMove(e);
      },
      onPointerUp(e) {
        stop();
        drag.onPointerUp(e);
      },
      onPointerCancel(e) {
        stop();
        drag.onPointerCancel(e);
      },

      "data-node": n.id,
      "data-menu-open": menu["aria-expanded"] || undefined,
      onClick(e) {
        if (!e.target.closest("button")) open(e);
      },
      onContextMenu(e) {
        e.preventDefault();
        if (api.mobile) return;
        if (!e.target.closest(".expand, .ol-action")) menu.onClick(e);
      },
    },
    controlProps: { onClick: open, "aria-controls": menu["aria-controls"] },
  };
}

export function PanelRow({ n, api }) {
  const { rowProps, controlProps } = useItemRow(n, api, "subitem");
  return (
    <TreeRow showArrow rowProps={rowProps} {...controlProps}>
      {n.title}
    </TreeRow>
  );
}

// The disclosure button remains the keyboard and screen-reader control.
function GuideHit({ collapse }) {
  return (
    <span
      className="guide-hit"
      aria-hidden="true"
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => {
        e.stopPropagation();
        if (e.detail < 2) collapse();
      }}
    />
  );
}

function Row({ n, api, depth, guide, last }) {
  const { closed, catalog, selected, toggle, menuButton, mobile, shortcut } =
    api;
  const { rowProps, controlProps } = useItemRow(n, api, "row");
  const expanded = !closed.has(n.id),
    children = n.items,
    branch = !!children.length;
  const flat = depth >= (mobile ? 5 : 6);
  const collapse = () => toggle(n.id);
  const reveal = useBranchMotion(expanded && branch, closed);
  const type = catalog.get(n.type);
  const active = selected === n.id || api.batch.marked.has(n.id);
  return (
    <li style={{ "--depth": Math.min(5, depth - 1) }}>
      <div className={active ? "entry chosen" : "entry"} {...rowProps}>
        {branch && (
          <button
            className="expand"
            aria-label={(expanded ? "Recolher " : "Expandir ") + n.title}
            aria-expanded={expanded}
            onClick={() => toggle(n.id)}
          >
            <ChevronRightIcon />
          </button>
        )}
        <button
          className="row-type"
          aria-label={"Alterar tipo de " + n.title}
          title={"Alterar tipo · " + type.title}
          {...api.menuButton("type", n.id, "tree-icon")}
        >
          <Symbol type={type} title={n.title} />
        </button>
        <button
          className="node-name"
          title={n.title}
          aria-pressed={api.batch.marked.has(n.id)}
          aria-current={selected === n.id ? "true" : undefined}
          {...controlProps}
          onKeyDown={(e) => shortcut(e, n)}
        >
          <span>{n.title}</span>
        </button>
        <span className="row-tools">
          {mobile ? (
            <IconButton
              label={"Ações de " + n.title}
              icon={n.pinned ? BookmarkIcon : EllipsisHorizontalIcon}
              data-pinned={n.pinned || undefined}
              aria-description={n.pinned ? "Item fixado" : undefined}
              {...menuButton("item", n.id, "more")}
            />
          ) : (
            <IconButton
              icon={BookmarkIcon}
              data-pin=""
              aria-pressed={!!n.pinned}
              label={(n.pinned ? "Desafixar " : "Fixar ") + n.title}
              onClick={(e) => api.pin(n.id, e.detail)}
            />
          )}
        </span>
        {last && guide}
      </div>
      {reveal.visible && (
        <ul
          ref={reveal.ref}
          inert={!expanded}
          className={"branch " + (flat ? "flat" : "")}
        >
          {children.map((k, i) => {
            const lastChild = i === children.length - 1;
            const hit = flat ? null : <GuideHit collapse={collapse} />;
            return k.pinned ? (
              <li
                key={k.id}
                style={{ "--depth": Math.min(5, depth) }}
                aria-disabled="true"
                className="pin-origin"
              >
                <div className="entry">
                  <span className="row-type">
                    <Symbol type={catalog.get(k.type)} title={k.title} />
                  </span>
                  <span className="ellipsis">{k.title}</span>
                  <BookmarkIcon aria-hidden="true" />
                  {lastChild && hit}
                </div>
                {!lastChild && hit}
              </li>
            ) : (
              <Row
                key={k.id}
                n={k}
                api={api}
                depth={depth + 1}
                guide={hit}
                last={lastChild}
              />
            );
          })}
        </ul>
      )}
      {!last && guide}
    </li>
  );
}
export function BoardColumn({ col, api }) {
  const { add, closed } = api;
  const scroll = useScrollRef(col.id);
  const {branches, count, rows} = React.useMemo(() => {
    const branches = [];
    let count = 0;
    function visit(item) {
      count++;
      if (item.items.length) branches.push(item);
      item.items.forEach(visit);
    }
    col.items.forEach(visit);
    return {branches, count, rows: columnRows(col)};
  }, [col]);
  const collapsed = branches.length && branches.every((n) => closed.has(n.id));
  const drag = useDrag(col, api, true);
  return (
    <section
      ref={api.mobile ? undefined : smoothCorners}
      className="card"
      tabIndex={0}
      aria-keyshortcuts="Control+D Control+C Control+V Control+X Control+R"
      data-focus-col={api.spot === col.id || undefined}
      data-column-cut={api.cutId === col.id || undefined}
      onFocus={e=>{
        if(e.target===e.currentTarget){
          api.batch.clear();
          api.focusColumn(col.id);
        }
      }}
      onClickCapture={e=>{
        api.focusColumn(col.id);
        if (!e.target.closest("[data-node]")) api.batch.clear();
      }}
      aria-label={col.title}
      data-col={col.id}
    >
      <header data-movable={api.columnCount > 1 || undefined} {...drag}>
        <button
          ref={smoothCorners}
          type="button"
          className={"col-emoji" + (col.emoji ? "" : " empty")}
          aria-label={
            (col.emoji ? "Alterar emoji da coluna " : "Escolher emoji da coluna ") +
            col.title
          }
          title={col.emoji ? "Alterar emoji" : "Escolher emoji"}
          onPointerDown={(e) => e.stopPropagation()}
          {...api.menuButton("colEmoji", col.id, "col-emoji-icon")}
        >
          {col.emoji ? (
            <span aria-hidden="true">{col.emoji}</span>
          ) : (
            <FaceSmileIcon aria-hidden="true" />
          )}
        </button>
        {api.editingColumn === col.id ? (
          <input
            className="column-title"
            aria-label="Nome da coluna"
            autoFocus
            defaultValue={col.title}
            onFocus={(e) => e.target.select()}
            onPointerDown={(e) => e.stopPropagation()}
            onBlur={(e) => api.finishTitle(col.id, e.target.value)}
            onKeyDown={(e) => {
              if (e.nativeEvent.isComposing) return;
              if (e.key === "Escape" || e.key === "Enter") {
                e.preventDefault();
                e.stopPropagation();
                if (e.key === "Escape") e.currentTarget.value = col.title;
                e.currentTarget.blur();
              }
            }}
          />
        ) : (
          <h2 title={col.title}>
            {api.mobile
              ? count + (count === 1 ? " item" : " itens")
              : col.title}
          </h2>
        )}
        {!api.mobile && <small className="count">{count}</small>}
        {api.mobile ? (
          <IconButton
            icon={FunnelIcon}
            label="Filtrar por tipo"
            aria-haspopup="dialog"
            onClick={() => api.dialog({ kind: "search", filtering: true })}
          />
        ) : (
          <IconButton
            icon={PlusIcon}
            label="Adicionar item"
            data-guide-add={api.guideCol === col.id || undefined}
            onClick={() => add(col.id)}
          />
        )}
        {!!branches.length && (
          <IconButton
            label={
              (collapsed ? "Expandir tudo em " : "Recolher tudo em ") +
              col.title
            }
            icon={collapsed ? ArrowsPointingOutIcon : ArrowsPointingInIcon}
            onClick={() => api.toggleAll(branches, !!collapsed)}
          />
        )}
        <IconButton
          icon={EllipsisHorizontalIcon}
          label={"Opções da coluna " + col.title}
          {...api.menuButton("col", col.id, "column")}
        />
      </header>
      <div className="scroll-tree" {...scroll}>
        <ul className="tree">
          {rows.map((n) => (
            <Row n={n} key={n.id} depth={1} api={api} />
          ))}
        </ul>
        {!count && (
          <div className="empty-column">
            <span className="model-mark" aria-hidden="true">
              <FolderPlusIcon />
            </span>
            <h3>Coluna vazia</h3>
            <p>
              {api.mobile
                ? "Toque no + no canto inferior direito para criar seu primeiro item."
                : "Use o + acima para criar um item ou arraste um para cá."}
            </p>
          </div>
        )}
      </div>
    </section>
  );
}

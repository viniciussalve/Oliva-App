import React, { useLayoutEffect, useRef } from "react";
import { parse, register, render } from "pele/core";
import flowchart from "pele/diagrams/flowchart";
import { stats } from "./model";
import { smoothCorners } from "./corners";

register(flowchart);

// Para árvores grandes, mantenha a visão geral. A lista continua completa.
function outline(item, total) {
  const nodes = [];
  const overview = total > 80;
  function add(n, parent) {
    const index = nodes.length;
    const count = overview && index > 0 && n.items.length ? stats(n).count : 0;
    const label = n.title + (count ? " · +" + count : "");
    nodes.push({ parent, label, id: n.id });
    if (overview && index > 0) return;
    const children = overview ? n.items.slice(0, 32) : n.items;
    for (const child of children) add(child, index);
    const more = n.items.length - children.length;
    if (more)
      nodes.push({
        parent: index,
        label: "Mais " + more + (more === 1 ? " item" : " itens"),
      });
  }
  add(item, null);
  return JSON.stringify(nodes);
}

function draw(nodes, fontFamily) {
  // O parser só recebe a topologia. Títulos repetidos ou com sintaxe de
  // diagrama nunca viram comandos, IDs, URLs ou marcação.
  const lines = ["flowchart LR", "n0(0)"];
  nodes.forEach(({ parent }, i) => {
    if (i) lines.push("n" + parent + " --- n" + i + "(" + i + ")");
  });
  const model = parse(lines.join("\n"), {
    config: {
      flowchart: { nodeSpacing: 10, rankSpacing: 32, wrappingWidth: 125 },
    },
  });
  nodes.forEach(({ label }, i) => {
    const chars = Array.from(label);
    const text = chars.length > 52 ? chars.slice(0, 51).join("") + "…" : label;
    model.nodes.get("n" + i).text = text
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;");
  });
  return render(model, {
    fontFamily,
    fontSize: 13,
    padding: 12,
    autoDirection: false,
    responsive: false,
    images: false,
    links: false,
  }).svg;
}

export function BranchMap({ item, total, open }) {
  const ref = useRef(null);
  const data = React.useMemo(() => outline(item, total), [item.items, item.title, item.id, total]);
  // Edições da nota e mudanças de estado do salvamento não recriam o SVG.
  useLayoutEffect(() => {
    const container = ref.current;
    const nodes = JSON.parse(data);
    try {
      container.innerHTML = draw(nodes, getComputedStyle(container).fontFamily);
      const svg = container.firstElementChild;
      svg.style.setProperty("--map-width", svg.viewBox.baseVal.width + "px");
      const firstView = !container.dataset.ready;
      container.querySelectorAll(".pele-node").forEach((group) => {
        const index = Number(group.dataset.id.slice(1));
        const node = nodes[index];
        const title = document.createElementNS(group.namespaceURI, "title");
        title.textContent = node.label;
        group.prepend(title);
        if (index && node.id) {
          group.dataset.link = node.id;
          group.setAttribute("role", "link");
          group.setAttribute("tabindex", "0");
          group.setAttribute("aria-label", "Abrir " + node.label);
        }
      });
      container.hidden = false;
      if (firstView) {
        container.scrollTop =
          (container.scrollHeight - container.clientHeight) / 2;
        container.dataset.ready = "true";
      }
    } catch {
      container.replaceChildren();
      container.hidden = true;
    }
  }, [data]);
  function follow(e) {
    const id = e.target.closest("[data-link]")?.dataset.link;
    if (id) {
      e.preventDefault();
      open(id);
    }
  }
  return (
    <figure
      ref={smoothCorners}
      className="map-frame"
      aria-label={"Diagrama de " + item.title}
    >
      <div
        className="branch-map"
        ref={ref}
        onClick={follow}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") follow(e);
        }}
      />
    </figure>
  );
}

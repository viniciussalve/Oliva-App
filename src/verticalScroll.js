const areas =
  ".scroll-tree,.details-scroll,.sheet-scroll,.branch-map,.menu-scroll,.all-icons,.type-options,.ol-conteudo,textarea";

export function watchVerticalScroll() {
  const events = new AbortController();
  const opts = { signal: events.signal, capture: true, passive: true };
  const timers = new Map();
  let near;
  function highlight(area) {
    if (area === near) return;
    near?.removeAttribute("data-edge-y");
    near = area;
    near?.setAttribute("data-edge-y", "");
  }
  function track(e) {
    if (e.pointerType === "touch") return;
    let area = e.target.closest?.(areas);
    while (area) {
      const r = area.getBoundingClientRect();
      if (
        e.clientX >= r.right - 24 &&
        e.clientX <= r.right &&
        e.clientY >= r.top &&
        e.clientY <= r.bottom &&
        area.scrollHeight > area.clientHeight
      )
        break;
      area = area.parentElement?.closest(areas);
    }
    highlight(area);
  }
  document.addEventListener("pointermove", track, opts);
  document.addEventListener(
    "pointerout",
    (e) => {
      if (near && !near.contains(e.relatedTarget)) highlight(null);
    },
    opts,
  );
  window.addEventListener("blur", () => highlight(null), {
    signal: events.signal,
  });
  document.addEventListener(
    "scroll",
    ({ target: area }) => {
      if (!area.matches?.(areas) || area.scrollHeight <= area.clientHeight)
        return;
      clearTimeout(timers.get(area));
      area.setAttribute("data-scroll-y", "");
      timers.set(
        area,
        setTimeout(() => {
          area.removeAttribute("data-scroll-y");
          timers.delete(area);
        }, 650),
      );
    },
    opts,
  );
  return () => {
    events.abort();
    highlight(null);
    timers.forEach((id, area) => {
      clearTimeout(id);
      area.removeAttribute("data-scroll-y");
    });
  };
}

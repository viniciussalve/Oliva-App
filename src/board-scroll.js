// Temporary leading space lets even the first column reach the center.
export function leading(board) {
  return Number(board.dataset.leading || 0);
}
export function position(board) {
  return board.scrollLeft - leading(board);
}
function motion() {
  return matchMedia("(prefers-reduced-motion: reduce)").matches
    ? "instant"
    : "smooth";
}
function pad(board, amount) {
  const x = position(board);
  board.dataset.leading = amount;
  board.style.setProperty("--leading", amount + "px");
  board.scrollLeft = x + amount;
}
export function attachBoardScroll(board, initial, focus, didDrag) {
  const events = new AbortController();
  const opts = { signal: events.signal };
  let pan, target, wheelTimer, wheelGoal;
  function endWheel() {
    clearTimeout(wheelTimer);
    wheelTimer = undefined;
    wheelGoal = undefined;
  }
  const slider = board.parentElement.querySelector(".board-slider");
  let hideTimer,
    sliding = false;
  function sync() {
    const max = board.scrollWidth - board.clientWidth;
    slider.disabled = max <= 0;
    slider.max = max;
    slider.value = board.scrollLeft;
  }
  const size = new ResizeObserver(sync);
  size.observe(board);
  const columns = new MutationObserver(sync);
  columns.observe(board, { childList: true });
  board.scrollLeft = initial;
  sync();
  board.addEventListener(
    "scroll",
    () => {
      sync();
      slider.classList.add("scrolling");
      clearTimeout(hideTimer);
      hideTimer = setTimeout(() => slider.classList.remove("scrolling"), 650);
    },
    opts,
  );
  slider.addEventListener(
    "pointerdown",
    () => {
      endWheel();
      sliding = true;
      target = null;
    },
    opts,
  );
  function releaseSlider() {
    if (!sliding) return;
    sliding = false;
    align();
  }
  for (const type of ["pointerup", "pointercancel", "blur"])
    window.addEventListener(type, releaseSlider, opts);
  slider.addEventListener(
    "input",
    () => {
      board.scrollLeft = slider.valueAsNumber;
    },
    opts,
  );
  slider.addEventListener(
    "keydown",
    (e) => {
      if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(e.key))
        return;
      e.preventDefault();
      const step =
        board.firstElementChild.offsetWidth +
        parseFloat(getComputedStyle(board).columnGap);
      board.scrollBy({
        left: /Right|Up/.test(e.key) ? step : -step,
        behavior: motion(),
      });
    },
    opts,
  );
  function align(drift = 0) {
    if (sliding || wheelTimer || pan || board.closest(".is-moving")) return;
    const x = position(board);
    if (target < 0 && leading(board) && x === 0) return;
    const removingSpace = leading(board) > 0 && x >= 0;
    if (removingSpace) pad(board, 0);
    if (target != null && Math.abs(x - target) < 1) {
      // Removing leading space fires another scrollend at the same logical
      // position. Preserve the center for that event before resuming snaps.
      if (!removingSpace) target = null;
      return;
    }
    target = null;
    const first = board.firstElementChild;
    if (!first) return;
    const step =
      first.offsetWidth + parseFloat(getComputedStyle(board).columnGap);
    const projected = Math.max(
      -leading(board),
      Math.min(
        x + drift,
        board.scrollWidth - board.clientWidth - leading(board),
      ),
    );
    const left =
      projected < 0
        ? Math.min(
            0,
            Math.round((projected + leading(board)) / step) * step -
              leading(board),
          )
        : Math.round(projected / step) * step;
    const destination =
      Math.abs(left - projected) <= step * 0.48 ? left : projected;
    if (Math.abs(destination - x) < 1) return;
    board.scrollTo({ left: destination + leading(board), behavior: motion() });
  }
  board.addEventListener("scrollend", () => align(), opts);
  board.addEventListener(
    "dblclick",
    (e) => {
      endWheel();
      const card = e.target.closest(".card");
      if (
        !card ||
        didDrag.current ||
        e.target.closest("button,input,.entry,.pin-origin")
      )
        return;
      const rect = card.getBoundingClientRect();
      const bounds = board.getBoundingClientRect();
      target = Math.round(
        position(board) +
          rect.left +
          rect.width / 2 -
          bounds.left -
          bounds.width / 2,
      );
      if (target < -leading(board)) pad(board, -target);
      focus(card.dataset.col);
      board.scrollTo({ left: target + leading(board), behavior: motion() });
    },
    opts,
  );
  const workspace = board.parentElement;
  workspace.addEventListener(
    "wheel",
    (e) => {
      if (
        e.defaultPrevented ||
        e.ctrlKey ||
        e.metaKey ||
        e.shiftKey ||
        !e.deltaY ||
        Math.abs(e.deltaX) >= Math.abs(e.deltaY) ||
        pan ||
        board.closest(".is-moving") ||
        (e.target !== slider &&
          e.target !== workspace &&
          !board.contains(e.target))
      )
        return;
      const rect = board.getBoundingClientRect();
      if (e.clientY < rect.top || e.clientY > rect.bottom) return;
      const tree = e.target.closest(".card")?.querySelector(".scroll-tree");
      const dy = e.deltaY;
      if (
        tree &&
        (dy < 0
          ? tree.scrollTop > 0
          : tree.scrollTop + tree.clientHeight < tree.scrollHeight - 1)
      ) {
        // Preserve native scrolling over the list, including trackpad momentum.
        if (!tree.contains(e.target)) {
          e.preventDefault();
          tree.scrollTop +=
            dy *
            (e.deltaMode === 1
              ? 18
              : e.deltaMode === 2
                ? tree.clientHeight
                : 1);
        }
        return;
      }
      const first = board.firstElementChild;
      if (!first) return;
      e.preventDefault();
      target = null;
      const step =
        first.offsetWidth + parseFloat(getComputedStyle(board).columnGap);
      // One wheel notch must travel far enough to escape the current snap point.
      const delta =
        e.deltaMode || Math.abs(dy) >= 48 ? Math.sign(dy) * step : dy;
      const notch = Math.abs(delta) === step;
      const from = notch ? (wheelGoal ?? board.scrollLeft) : board.scrollLeft;
      endWheel();
      const left = Math.max(
        0,
        Math.min(board.scrollWidth - board.clientWidth, from + delta),
      );
      if (notch) wheelGoal = left;
      board.scrollTo({ left, behavior: notch ? motion() : "instant" });
      wheelTimer = setTimeout(
        () => {
          endWheel();
          align();
        },
        notch && motion() === "smooth" ? 360 : 120,
      );
    },
    { ...opts, passive: false },
  );
  workspace.addEventListener(
    "pointerdown",
    (e) => {
      if (
        e.pointerType !== "mouse" ||
        e.button !== 0 ||
        !e.isPrimary ||
        (e.target !== workspace && !board.contains(e.target)) ||
        e.target.closest("header,button,input,li,.entry")
      )
        return;
      const rect = board.getBoundingClientRect();
      if (e.clientY < rect.top || e.clientY >= rect.top + board.clientHeight)
        return;
      endWheel();
      board.scrollTo({ left: board.scrollLeft, behavior: "instant" });
      pan = {
        time: e.timeStamp,
        velocity: 0,
        id: e.pointerId,
        x: e.clientX,
        start: board.scrollLeft,
        moved: false,
      };
    },
    opts,
  );
  window.addEventListener(
    "pointermove",
    (e) => {
      if (!pan || e.pointerId !== pan.id) return;
      const dx = pan.x - e.clientX;
      if (!pan.moved) {
        if (Math.abs(dx) < 5) return;
        pan.moved = didDrag.current = true;
        board.setPointerCapture(pan.id);
        board.classList.add("sliding");
        target = null;
      }
      const before = board.scrollLeft;
      board.scrollLeft = pan.start + dx;
      const elapsed = Math.max(1, e.timeStamp - pan.time);
      const speed = (board.scrollLeft - before) / elapsed;
      pan.velocity = elapsed > 80 ? 0 : pan.velocity * 0.4 + speed * 0.6;
      pan.time = e.timeStamp;
    },
    opts,
  );
  function finish(e) {
    if (!pan || (e.pointerId != null && pan.id !== e.pointerId)) return;
    const moved = pan.moved;
    // Project once so momentum and snap share one interruptible movement.
    const drift =
      e.type === "pointerup" && moved && motion() === "smooth"
        ? Math.max(-44, Math.min(44, pan.velocity * 50)) *
          Math.max(0, 1 - (e.timeStamp - pan.time) / 90)
        : 0;
    pan = null;
    board.classList.remove("sliding");
    if (moved) align(drift);
  }
  for (const type of ["pointerup", "pointercancel", "blur"])
    window.addEventListener(type, finish, opts);
  board.addEventListener("lostpointercapture", finish, opts);
  return () => {
    endWheel();
    clearTimeout(hideTimer);
    size.disconnect();
    columns.disconnect();
    events.abort();
    board.classList.remove("sliding");
    delete board.dataset.leading;
    board.style.removeProperty("--leading");
  };
}

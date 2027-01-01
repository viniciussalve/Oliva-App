// Keep the highlight inside the hovered row so it follows scrolling, even in
// nested trees. Only the paint moves. Hit targets and focus stay in place.
const rows = ".tree .entry[data-node], button.choice";
const previous = new WeakMap();

export function fluidHover(event) {
  if (event.pointerType !== "mouse" || event.buttons) return;
  const row = event.target.closest(rows);
  if (
    !row ||
    (event.relatedTarget instanceof Node &&
      row.contains(event.relatedTarget)) ||
    !row.matches(":hover")
  )
    return;
  const group = row.closest(".tree, .menu-scroll, .sheet-scroll");
  if (
    !group ||
    !matchMedia("(hover: hover) and (prefers-reduced-motion: no-preference)")
      .matches
  )
    return;

  const last = previous.get(group);
  previous.set(group, { row, time: event.timeStamp });
  if (!last || !last.row.isConnected || event.timeStamp - last.time > 1200)
    return;
  const from = last.row.getBoundingClientRect();
  const to = row.getBoundingClientRect();
  const dy = from.top - to.top;
  if (!dy || Math.abs(dy) > 2 * from.height || from.left !== to.left) return;

  row.animate(
    [{ transform: `translateY(${dy}px)` }, { transform: "translateY(0)" }],
    {
      pseudoElement: "::after",
      duration: 210,
      easing: "cubic-bezier(0.22, 1, 0.36, 1)",
    },
  );
}

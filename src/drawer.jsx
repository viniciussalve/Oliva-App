import React, { useRef, useState, useLayoutEffect } from "react";
const reduced = matchMedia("(prefers-reduced-motion: reduce)");

// Solução da mola criticamente amortecida. Posição em frações da largura,
// velocidade em larguras por segundo. A animação pode mudar de destino.
function sample(start, velocity, target, t) {
  const w = 24,
    displacement = start - target,
    c = velocity + w * displacement;
  const decay = Math.exp(-w * t);
  return [
    target + (displacement + c * t) * decay,
    (velocity - w * c * t) * decay,
  ];
}
export function Drawer({ children, close }) {
  const shown = !!children;
  const [leaving, retain] = useState(false);
  const last = useRef(null),
    layer = useRef(null),
    flight = useRef(null),
    gesture = useRef(null);
  useLayoutEffect(() => {
    if (shown) last.current = children;
  });
  function interrupt() {
    const anim = flight.current;
    if (!anim) return [0, 0];
    const state = anim.value();
    anim.cancel();
    flight.current = null;
    return state;
  }
  function glide(target, from, velocity) {
    const el = layer.current;
    const pane = el.lastElementChild,
      shade = el.firstElementChild;
    const duration = target ? 240 : 280;
    const frames = Array.from({ length: 41 }, (_, i) =>
      i === 40
        ? target
        : sample(from, velocity, target, (duration * i) / 40000)[0],
    );
    const options = { duration, fill: "both" };
    const slide = pane.animate(
      frames.map((x) => ({ transform: "translate3d(" + 100 * x + "%,0,0)" })),
      options,
    );
    const dim = shade.animate(
      frames.map((x) => ({ opacity: Math.min(1, Math.max(0, 1 - x)) })),
      options,
    );
    const cancel = () => {
      slide.onfinish = null;
      slide.cancel();
      dim.cancel();
    };
    flight.current = {
      cancel,
      value: () => sample(from, velocity, target, slide.currentTime / 1000),
    };
    slide.onfinish = () => {
      if (target) {
        retain(false);
        last.current = null;
      } else cancel();
      flight.current = null;
    };
  }
  useLayoutEffect(() => {
    if (!layer.current) return;
    const state = flight.current ? interrupt() : [shown ? 1 : 0, 0];
    const hand = gesture.current;
    gesture.current = null;
    if (reduced.matches) {
      retain(false);
      return;
    }
    if (shown) retain(true);
    glide(shown ? 0 : 1, hand?.x ?? state[0], hand?.v ?? state[1]);
  }, [shown]);
  useLayoutEffect(
    () => () => {
      interrupt();
    },
    [],
  );
  function start(e) {
    if (
      !shown ||
      reduced.matches ||
      !e.isPrimary ||
      e.button !== 0 ||
      !e.target.closest(".path") ||
      e.target.closest("button")
    )
      return;
    const el = layer.current.lastElementChild;
    const [x, v] = interrupt();
    el.setPointerCapture(e.pointerId);
    gesture.current = {
      id: e.pointerId,
      origin: e.clientX,
      start: x,
      x,
      v,
      t: e.timeStamp,
      width: el.offsetWidth,
    };
    paint(x);
  }
  function paint(x) {
    layer.current.lastElementChild.style.transform =
      "translate3d(" + 100 * x + "%,0,0)";
    layer.current.firstElementChild.style.opacity = String(Math.min(1, 1 - x));
  }
  function move(e) {
    const g = gesture.current;
    if (!g || g.id !== e.pointerId) return;
    const offset = g.start + (e.clientX - g.origin) / g.width;
    const x = offset < 0 ? (offset * 0.08) / (1 - offset) : Math.min(1, offset);
    const dt = e.timeStamp - g.t;
    if (dt > 0)
      g.v = Math.max(
        -4,
        Math.min(4, 0.3 * g.v + (0.7 * (x - g.x) * 1000) / dt),
      );
    g.x = x;
    g.t = e.timeStamp;
    paint(x);
  }
  function release(e) {
    const g = gesture.current;
    if (!g || g.id !== e.pointerId) return;
    if (e.timeStamp - g.t > 75) g.v = 0;
    const dismiss =
      e.type === "pointerup" && g.x > 0.03 && g.x + g.v * 0.16 > 0.45;
    layer.current.lastElementChild.style.transform = "";
    layer.current.firstElementChild.style.opacity = "";
    if (dismiss) {
      g.id = null;
      close();
    } else {
      gesture.current = null;
      glide(0, g.x, g.v);
    }
  }
  if (!shown && !leaving) return null;
  return (
    <div
      className="panel-layer"
      inert={!shown}
      aria-hidden={!shown || undefined}
      ref={layer}
      onPointerDown={start}
      onPointerMove={move}
      onPointerUp={release}
      onPointerCancel={release}
      onLostPointerCapture={release}
    >
      <div className="panel-shade" aria-hidden="true" />
      {shown ? children : last.current}
    </div>
  );
}

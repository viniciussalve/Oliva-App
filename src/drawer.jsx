import React, { useRef, useState, useLayoutEffect } from "react";
import { prefersMotion, sampleSpring, project, rubberband } from "./spring";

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
  function glide(target, from, velocity, { flick = false } = {}) {
    const el = layer.current;
    const pane = el.lastElementChild,
      shade = el.firstElementChild;
    const config =
      flick && target === 0
        ? { response: 0.34, damping: 0.82 }
        : { response: target ? 0.26 : 0.36, damping: 1 };
    const spring = sampleSpring(from, velocity, target, config, {
      steps: 40,
      precision: target ? 0.008 : 0.002,
      velocityPrecision: target ? 0.06 : 0.02,
      minMs: target ? 210 : 260,
      maxMs: target ? 300 : 480,
    });
    const options = { duration: spring.duration, fill: "both" };
    const slide = pane.animate(
      spring.values.map((x) => ({
        transform: "translate3d(" + 100 * x + "%,0,0)",
      })),
      options,
    );
    const dim = shade.animate(
      spring.values.map((x) => ({ opacity: Math.min(1, Math.max(0, 1 - x)) })),
      options,
    );
    const cancel = () => {
      slide.onfinish = null;
      slide.cancel();
      dim.cancel();
    };
    flight.current = {
      cancel,
      value: () => spring.at(slide.currentTime),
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
    if (!prefersMotion()) {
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
      !prefersMotion() ||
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
    layer.current.firstElementChild.style.opacity = String(
      Math.min(1, Math.max(0, 1 - x)),
    );
  }
  function move(e) {
    const g = gesture.current;
    if (!g || g.id !== e.pointerId) return;
    const offset = g.start + (e.clientX - g.origin) / g.width;
    const x =
      offset < 0 ? rubberband(offset, 0.12, 0.55) : Math.min(1, offset);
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
    const projected = g.x + project(g.v * g.width, 0.994) / g.width;
    const dismiss = e.type === "pointerup" && g.x > 0.03 && projected > 0.45;
    layer.current.lastElementChild.style.transform = "";
    layer.current.firstElementChild.style.opacity = "";
    if (dismiss) {
      g.id = null;
      close();
    } else {
      gesture.current = null;
      glide(0, g.x, g.v, { flick: Math.abs(g.v) > 0.45 });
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

// Unified Apple-style spring physics for Oliva (single clock, tight choreography).
// Parameters: response (natural period in seconds) and damping (1 = critically damped, < 1 = underdamped).
const motionQuery =
  typeof matchMedia === "function"
    ? matchMedia("(prefers-reduced-motion: no-preference)")
    : { matches: false };

export function prefersMotion() {
  return motionQuery.matches;
}

// Use the same duration (in ms) and curve as the surrounding CSS controls.
export function motionTiming(element, tier) {
  const style = getComputedStyle(element);
  return {
    duration: parseFloat(style.getPropertyValue("--motion-" + tier)),
    easing: style.getPropertyValue("--ease-tight").trim(),
  };
}

// Three harmonized tiers shared across the whole interface:
// - tactile: menus, presses, chevrons, micro exits (crisp & immediate)
// - spatial: branches, row shifts, column moves (tight & locked together)
// - surface: drawers, sheets, large overlays (grounded, zero mushy tail)
export const SPRINGS = {
  tactile: { response: 0.19, damping: 1 },
  spatial: { response: 0.23, damping: 1 },
  surface: { response: 0.28, damping: 1 },
  surfaceExit: { response: 0.22, damping: 1 },
  flick: { response: 0.28, damping: 0.85 },
};

export function scaleResponse(base, distance, reference = 340, span = 0.06) {
  return base + span * Math.min(1, Math.sqrt(Math.max(0, distance) / reference));
}

export function springAt(
  from,
  velocity,
  to,
  t,
  { response = SPRINGS.surface.response, damping = 1 } = {},
) {
  const w = (2 * Math.PI) / response;
  const x0 = from - to;
  if (damping >= 1) {
    const c = velocity + w * x0;
    const decay = Math.exp(-w * t);
    return [
      to + (x0 + c * t) * decay,
      (velocity - w * c * t) * decay,
    ];
  }
  const wd = w * Math.sqrt(1 - damping * damping);
  const a = x0;
  const b = (velocity + damping * w * x0) / wd;
  const decay = Math.exp(-damping * w * t);
  const cos = Math.cos(wd * t);
  const sin = Math.sin(wd * t);
  return [
    to + decay * (a * cos + b * sin),
    decay *
      ((b * wd - damping * w * a) * cos - (a * wd + damping * w * b) * sin),
  ];
}

export function springDuration(
  from,
  velocity,
  to,
  config = {},
  { precision = 0.002, velocityPrecision = 0.015, minMs = 130, maxMs = 420 } = {},
) {
  const step = 0.008;
  const maxS = maxMs / 1000;
  let settled = 0;
  for (let t = minMs / 1000; t <= maxS; t += step) {
    const [x, v] = springAt(from, velocity, to, t, config);
    if (Math.abs(x - to) <= precision && Math.abs(v) <= velocityPrecision) {
      settled += step;
      if (settled >= 0.016) return Math.round(t * 1000);
    } else {
      settled = 0;
    }
  }
  return maxMs;
}

export function sampleSpring(
  from,
  velocity,
  to,
  config = {},
  {
    steps = 40,
    precision = 0.002,
    velocityPrecision = 0.015,
    minMs = 130,
    maxMs = 420,
  } = {},
) {
  const duration = springDuration(from, velocity, to, config, {
    precision,
    velocityPrecision,
    minMs,
    maxMs,
  });
  const values = Array.from({ length: steps + 1 }, (_, i) =>
    i === steps
      ? to
      : springAt(from, velocity, to, (duration * i) / (steps * 1000), config)[0],
  );
  const at = (ms) => {
    const t = Math.max(0, Math.min(duration, ms || 0)) / 1000;
    return springAt(from, velocity, to, t, config);
  };
  return { duration, values, at };
}

// Apple WWDC exponential momentum projection: current + project(v, deceleration).
export function project(velocity, deceleration = 0.994) {
  return ((velocity / 1000) * deceleration) / (1 - deceleration);
}

// Progressive resistance past a physical boundary.
export function rubberband(overshoot, dimension = 1, constant = 0.55) {
  return (
    (overshoot * dimension * constant) /
    (dimension + constant * Math.abs(overshoot))
  );
}

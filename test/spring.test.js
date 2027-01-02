import test from "node:test";
import assert from "node:assert/strict";
import {
  SPRINGS,
  scaleResponse,
  springAt,
  springDuration,
  sampleSpring,
  project,
  rubberband,
} from "../src/spring.js";

test("unified spring tiers stay ordered and tight", () => {
  assert(SPRINGS.tactile.response < SPRINGS.spatial.response);
  assert(SPRINGS.spatial.response < SPRINGS.surface.response);
  assert(scaleResponse(0.21, 34) < scaleResponse(0.21, 480));
});

test("critically damped spring never overshoots and settles cleanly on target", () => {
  const spring = sampleSpring(0, 0, 100, { response: 0.36, damping: 1 }, {
    steps: 40,
    precision: 0.2,
    velocityPrecision: 2,
  });
  assert.equal(spring.values[0], 0);
  assert.equal(spring.values.at(-1), 100);
  for (let i = 1; i < spring.values.length; i++) {
    assert(
      spring.values[i] >= spring.values[i - 1] - 1e-6 &&
        spring.values[i] <= 100 + 1e-6,
      `non-monotonic or overshoot at ${i}: ${spring.values[i]}`,
    );
  }
});

test("underdamped spring overshoots slightly when carrying flick momentum", () => {
  const spring = sampleSpring(0.2, -3.5, 0, { response: 0.34, damping: 0.82 }, {
    steps: 40,
    precision: 0.001,
    velocityPrecision: 0.01,
  });
  assert(
    Math.min(...spring.values) < -0.005,
    "expected subtle overshoot on momentum flick",
  );
  assert.equal(spring.values.at(-1), 0);
});

test("duration scales organically with displacement distance", () => {
  const small = springDuration(34, 0, 0, { response: 0.31, damping: 1 }, {
    precision: 0.4,
    velocityPrecision: 5,
    minMs: 200,
    maxMs: 460,
  });
  const tall = springDuration(480, 0, 0, { response: 0.38, damping: 1 }, {
    precision: 0.4,
    velocityPrecision: 5,
    minMs: 200,
    maxMs: 460,
  });
  assert(
    tall > small + 60,
    `expected tall branch (${tall}ms) to take noticeably longer than short branch (${small}ms)`,
  );
});

test("mid-flight interruption preserves position and velocity seamlessly", () => {
  const open = sampleSpring(0, 0, 300, { response: 0.34, damping: 1 }, {
    precision: 0.4,
    velocityPrecision: 5,
  });
  const [midX, midV] = open.at(90);
  assert(midX > 50 && midX < 250 && midV > 0);
  const reverse = sampleSpring(midX, midV, 0, { response: 0.3, damping: 1 }, {
    precision: 0.4,
    velocityPrecision: 5,
  });
  const [startX, startV] = reverse.at(0);
  assert(Math.abs(startX - midX) < 1e-6);
  assert(Math.abs(startV - midV) < 1e-6);
  // First step should carry momentum slightly before reversing, avoiding a brick-wall velocity discontinuity.
  const [afterX] = springAt(midX, midV, 0, 0.005, { response: 0.3, damping: 1 });
  assert(afterX > midX);
});

test("momentum projection and rubberband behave monotonically", () => {
  assert(project(1000, 0.994) > 150 && project(1000, 0.994) < 180);
  assert.equal(project(0), 0);
  const r1 = rubberband(-0.1, 0.12, 0.55);
  const r2 = rubberband(-0.5, 0.12, 0.55);
  const r3 = rubberband(-2.0, 0.12, 0.55);
  assert(r1 < 0 && r2 < r1 && r3 < r2);
  assert(Math.abs(r3) < 0.12, "rubberband must stay bounded by dimension");
});

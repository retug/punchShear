import test from "node:test";
import assert from "node:assert/strict";
import { base } from "../src/model";
import { analyze, sample } from "../src/engine";
import { signed, stations, stressRange, ratio, tip } from "../src/stress";
import { dist } from "../src/geometry";
const reversal = analyze({
  ...base,
  mx: 1000,
  drop: true,
  diameter: 0.375,
  fy: 60000,
  spacing: 4,
});
const support = reversal.sections[0];
function close(a: number, b: number) {
  assert.ok(Math.abs(a - b) < 1e-7, `expected ${a} to match ${b}`);
}
test("signed labels, both zero crossings and extreme locations", () => {
  assert.equal(signed(base, support.min.v, true), "−187.2 psi");
  assert.equal(signed(base, support.max.v, true), "+398.1 psi");
  const marks = stations(support);
  assert.equal(marks.filter((p) => p.v === 0).length, 2);
  for (const p of marks) close(sample(support, p.s / support.b).v, p.v);
  for (const p of [support.min, support.max])
    assert.ok(marks.some((q) => q.s === p.s));
});
test("plan sign convention and linear model heights use a common reference", () => {
  const ref = Math.max(...reversal.sections.map((s) => s.demand));
  const range = stressRange(...reversal.sections);
  for (const s of reversal.sections)
    for (const p of stations(s)) {
      const length = ratio(p.v, ref) * 10;
      const plan = tip(s, p, length, true);
      close(dist(p, plan), Math.abs(length));
      if (length !== 0)
        assert.equal(
          Math.sign((plan.x - p.x) * p.x + (plan.y - p.y) * p.y),
          Math.sign(length),
        );
      close(tip(s, p, length, false).z, (10 * p.v) / ref);
      close(range(p.v) - range(0), p.v / (support.max.v - support.min.v));
    }
});
test("uniform positive, negative, and zero stress plots include zero", () => {
  for (const vu of [0, -50, 50]) {
    const s = analyze({ ...base, mx: 0, my: 0, vu }).sections[0];
    const range = stressRange(s);
    close(range(0), vu === 0 ? 0.5 : vu < 0 ? 1 : 0);
    close(ratio(s.direct, s.demand), Math.sign(vu));
    assert.equal(signed(base, 0), "0");
    for (const p of stations(s)) close(p.v, s.direct);
  }
});
test("circular and open sections retain extrema and endpoints", () => {
  for (const position of ["Interior", "Edge", "Corner"] as const) {
    const s = analyze({
      ...base,
      shape: "Circle",
      position,
      vu: 0,
      mx: 70,
      my: -12,
    }).sections[0];
    const marks = stations(s);
    close(marks[0].s, 0);
    close(marks.at(-1)!.s, s.b);
    close(Math.min(...marks.map((p) => p.v)), s.min.v);
    close(Math.max(...marks.map((p) => p.v)), s.max.v);
    for (const p of marks) close(dist(p, tip(s, p, 10, true)), 10);
  }
});

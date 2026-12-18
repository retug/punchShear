import test from "node:test";
import assert from "node:assert/strict";
import katex from "katex";
import { analyze, project, sample } from "../src/engine";
import {
  base,
  examples,
  read,
  save,
  type Model,
  type Opening,
} from "../src/model";
import { stations } from "../src/stress";
import { steps } from "../src/equations";
import { report } from "../src/report";
const screenshot = examples["Circular opening · 6 in"];
const hole = (x: number, y = 0): Opening => ({
  shape: "Circle",
  x,
  y,
  width: 6,
  height: 6,
});
const slab = (...openings: Opening[]): Model => ({
  ...base,
  kind: "None",
  openings,
});
const close = (actual: number, expected: number, tol = 1e-6) =>
  assert.ok(Math.abs(actual - expected) < tol, actual + " vs " + expected);

for (const edition of ["19", "25"] as const)
  test(edition + " | supplied calcs.app opening, support demand", () => {
    const r = analyze({ ...screenshot, edition }),
      s = r.sections[0];
    assert.equal(s.segments.length, 5);
    close(s.gross, 121);
    close(s.b, 121 - (30.25 * 3) / Math.sqrt(24 ** 2 - 3 ** 2));
    close(s.x, -0.492, 0.0005);
    close(s.y, 0);
    close(s.load.my, 3.033, 0.0005);
    close(s.demand, 52.6, 0.05);
    close(s.ix, 226002.056, 0.001);
    close(s.iy, 215030.965, 0.001);
    assert.equal(r.removed.length, 2);
    assert.equal(r.credited, 22);
    close(r.av, (22 * Math.PI * 0.5 ** 2) / 4);
  });
test("JORDAHL EXPERT CSA example, independent geometry and demand comparison only", () => {
  const s = analyze({
    ...base,
    shape: "Rectangle",
    width: 8,
    height: 14,
    vu: 150,
    mx: 0,
    my: 0,
    nx: 2,
    ny: 2,
    fc: 7000,
    openings: [hole(16)],
  }).sections[0];
  close(s.b, 72.9, 0.05);
  close(s.demand, 262.8, 0.3);
});
test("4h uses clear face distance and strict cutoff", () => {
  const far = analyze(slab(hole(53)));
  close(far.holes[0].gap, 40);
  close(far.critical.b, 112);
  assert.ok(analyze(slab(hole(52.99))).critical.b < 112);
  const circular = analyze({ ...slab(hole(30, 40)), shape: "Circle" });
  close(circular.holes[0].gap, 37);
  assert.ok(circular.critical.b < circular.critical.gross);
});
test("rectangular shadows merge on a face and wrap at 180 degrees", () => {
  const a: Opening = { ...hole(24), shape: "Rectangle", width: 8 };
  const b = { ...a, x: -24 };
  const s = analyze(slab(a, a, b)).critical;
  close(s.b, 112 - (4 * 14 * 3) / 20);
  close(s.x, 0);
  close(s.y, 0);
  close(s.jxy, 0);
  const partial = analyze(slab(a, { ...a, y: 2 })).critical;
  close(partial.b, 112 - (14 * 8) / 20);
});
test("shadows across corners and disconnected runs have no fictitious shear segments", () => {
  for (const shape of ["Square", "Circle", "Wall end"] as const) {
    const s = analyze({ ...slab(hole(23, 23), hole(28, -5)), shape }).critical;
    close(s.b + s.gaps.reduce((sum, g) => sum + g.b.s - g.a.s, 0), s.gross);
    for (const seg of s.segments) {
      const station = (seg.p.s + seg.q.s) / 2;
      const p = sample(s, station / s.gross);
      close(project(s, p) * s.gross, station);
      close(p.x, (seg.p.x + seg.q.x) / 2);
      close(p.y, (seg.p.y + seg.q.y) / 2);
    }
    for (const p of s.points) close(s.direct + p.mxTerm + p.myTerm, p.v);
    for (const p of stations(s))
      assert.ok(!s.gaps.some((g) => p.s > g.a.s + 1e-7 && p.s < g.b.s - 1e-7));
  }
});
test("support, steel and drop calculate their own excluded lengths", () => {
  const r = analyze({ ...base, openings: [hole(22)], drop: true });
  assert.equal(r.sections.length, 3);
  for (const s of r.sections)
    close(s.gross - s.b, (s.bx * 3) / Math.sqrt(22 ** 2 - 9));
  const distant = analyze({ ...slab(hole(80)), drop: true });
  close(distant.sections[0].gross, distant.sections[0].b);
  assert.ok(distant.sections[1].gaps.length);
});
test("a distant hole physically intersects long reinforcement boundary", () => {
  const r = analyze({ ...base, rows: 10, spacing: 4, openings: [hole(54)] });
  assert.equal(r.holes[0].near, false);
  close(r.sections[1].gross - r.sections[1].b, 6);
});
test("reject holes reaching the support or slab boundary", () => {
  assert.throws(() => analyze(slab(hole(13))), /clear of the support/);
  assert.throws(
    () => analyze({ ...slab(hole(-8, 30)), position: "Edge" }),
    /free edge/,
  );
});
test("opening and legacy files round trip, PDF adds opening schedule", () => {
  assert.deepEqual(read(save(screenshot)), screenshot);
  const old = JSON.parse(save(base));
  delete old.inputs.openings;
  assert.deepEqual(read(JSON.stringify(old)), base);
  assert.equal(report(screenshot, analyze(screenshot)).getNumberOfPages(), 4);
});
test("display equations render in KaTeX for each section and layout", () => {
  for (const m of [
    screenshot,
    slab({ ...hole(-30, 5), shape: "Rectangle" }),
    {
      ...base,
      kind: "Stirrups" as const,
      drop: true,
      overrides: { drop: { vu: -50, mx: 10, my: -50 } },
    },
    { ...base, shape: "Circle" as const, units: "SI" as const },
  ]) {
    const r = analyze(m);
    for (const s of r.sections) {
      for (const step of steps(m, r, s))
        for (const row of step.rows) {
          const tex = row.join("=");
          assert.doesNotMatch(tex, /NaN|Infinity|undefined/);
          katex.renderToString(tex, { throwOnError: true, displayMode: true });
        }
    }
  }
});

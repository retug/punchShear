import test from "node:test";
import assert from "node:assert/strict";
import {
  base,
  examples,
  read,
  save,
  units,
  presets,
  type Model,
} from "../src/model";
import { analyze, project, sample } from "../src/engine";
import { report } from "../src/report";

function close(value: number, expected: number, tol = 1e-6) {
  assert.ok(
    Math.abs(value - expected) <= tol,
    `got ${value}, expected ${expected} +/- ${tol}`,
  );
}
for (const edition of ["19", "25"] as const) {
  test(edition + " | StructurePoint interior, including strip depth", () => {
    const a = analyze({
      ...examples["Interior · StructurePoint"],
      edition,
    }).critical;
    close(a.b, 87);
    close(a.gy, 0.4);
    close(a.jy, 40131, 0.5);
    close(a.demand, 166.7, 0.05);
    close(a.capacity, 189.7, 0.05);
    close(a.dcr, 0.88, 0.005);
  });
  test(
    edition + " | StructurePoint exterior, column to section transfer",
    () => {
      const a = analyze({
        ...examples["Edge · StructurePoint"],
        edition,
      }).critical;
      close(a.b, 59.5);
      close(a.gy, 0.383, 0.001);
      close(a.load.my, 54.65, 0.01);
      close(a.jy, 14110, 1);
      close(a.max.v, 211.9, 0.05);
      close(a.dcr, 1.12, 0.005);
      assert.ok(a.min.v < 0);
    },
  );
  test(edition + " | MNL-17(21) Example 1, perimeter limit", () => {
    const a = analyze({
      ...examples["Interior · ACI Handbook 1"],
      edition,
    }).critical;
    close(a.b, 118.4);
    close(a.jx, 97688, 0.5);
    close(a.vc, 275, 0.5);
    close(a.demand, 121, 1);
    close(a.capacity, 206, 0.5);
  });
  test(edition + " | JORDAHL US, pp. 12–14, comparison by quantity", () => {
    const r = analyze({ ...examples["Interior · JORDAHL"], edition });
    const [a, b] = r.sections;
    close(a.b, 106.5);
    close(a.demand, 273, 1);
    close(a.vs, 231.4, 0.1);
    close(b.b, 284.3, 0.05);
    close(b.capacity, 95, 0.2);
    close(b.demand, 89, 0.5);
    assert.equal(r.critical, b);
  });
  test(
    edition + " | Peikko inner values and documented outer discrepancy",
    () => {
      const r = analyze({ ...examples["Interior · Peikko DSA"], edition });
      const [a, b] = r.sections;
      close(a.b, 120);
      close(a.demand, 428.7, 1);
      close(a.vs, 356, 0.1);
      close(a.cap!, 445, 0.1);
      close(a.lambda, Math.sqrt(0.8));
      close(a.concreteOnly * 0.75, 199, 0.1);
      // Regression only. The source says 491 in and 102.4 psi. This layout does not reproduce them.
      close(b.b, 525.183, 0.001);
      close(b.demand, 95.682, 0.001);
      assert.ok(b.b > 491 * 1.05);
    },
  );
}
test("unreinforced circular section vs exact circumference", () => {
  const a = analyze({
    ...base,
    shape: "Circle",
    kind: "None",
    mx: 0,
    my: 0,
  }).critical;
  close(a.b, Math.PI * 28, 0.002);
  close(a.polar, a.area * 14 ** 2, 10);
  close(a.max.v, a.min.v, 1e-9);
});
test("circular corner contains only the active load path between edges", () => {
  const a = analyze({
    ...base,
    width: 24,
    shape: "Circle",
    position: "Corner",
    kind: "None",
  }).critical;
  close(a.b, 16 * (Math.PI / 2 + 2 * Math.asin(0.75)), 0.01);
  close(a.points[0].y, -12);
  close(a.points.at(-1)!.x, -12);
});
test("edge, corner and wall end count only placed legs", () => {
  for (const [position, count] of [
    ["Interior", 12],
    ["Edge", 9],
    ["Corner", 6],
  ] as const) {
    const r = analyze({ ...base, position });
    close(r.av, (count * Math.PI * 0.5 ** 2) / 4);
    assert.equal(r.rails.length, count);
  }
  const wall = analyze({ ...base, shape: "Wall end", height: 12, width: 36 });
  close(wall.sections[0].b, 2 * (36 + 4) + 12 + 8);
  assert.ok(wall.notes.length);
});
test("coupled transfer satisfies the two centroidal moment equations", () => {
  const a = analyze({ ...base, position: "Corner" }).sections[0];
  assert.ok(Math.abs(a.ixy) > 100);
  close(a.jx * a.slopeY + a.jxy * a.slopeX, a.load.mx * a.gx * 12000);
  close(a.jy * a.slopeX + a.jxy * a.slopeY, a.load.my * a.gy * 12000);
});
test("section overrides, three sections and shallow section depth", () => {
  const r = analyze({
    ...base,
    drop: true,
    overrides: { drop: { vu: 2500, mx: 0, my: 0 } },
  });
  assert.deepEqual(
    r.sections.map((a) => a.d),
    [12, 12, 8],
  );
  assert.equal(r.critical.id, "drop");
  close(r.critical.demand, 2500000 / (464 * 8));
  close(r.sections[1].load.vu, 162);
  assert.throws(() => analyze({ ...base, drop: true, dx: 44 }));
});
test("stirrups use diameter and depth restrictions, cap and contribution", () => {
  const m: Model = { ...base, kind: "Stirrups", spacing: 4 };
  const r = analyze(m),
    a = r.sections[0];
  close(a.cap!, 4.5 * Math.sqrt(m.fc));
  close(a.vc, 2 * Math.sqrt(m.fc));
  close(a.vs, (r.av * m.fy) / (a.b * 4));
  assert.equal(r.warnings.length, 0);
  assert.ok(
    analyze({ ...m, diameter: 0.625 }).warnings.some((x) => x.includes("16")),
  );
});
test("user verification cannot bypass spacing or minimum steel", () => {
  const m = { ...base, h: 15, d: 13, qualified: true };
  close(analyze(m).sections[0].lambda, 1);
  for (const change of [
    { first: 8 },
    { diameter: 0.1 },
    { spacing: 12 },
    { qualified: false },
  ])
    assert.ok(analyze({ ...m, ...change }).sections[0].lambda < 1);
});
test("signed reversal leaves absolute DCR invariant", () => {
  const r = analyze(base),
    rev = analyze({ ...base, vu: -base.vu, mx: -base.mx, my: -base.my });
  close(r.critical.dcr, rev.critical.dcr);
  close(rev.critical.peak.v, -r.critical.peak.v);
});
test("US and SI share canonical loads and round trip through JSON", () => {
  const m: Model = {
    ...base,
    units: "SI",
    overrides: { support: { vu: -30, mx: 21, my: 15 } },
  };
  assert.deepEqual(read(save(m)), m);
  close(units(m).factor("len"), 25.4);
  close(units(m).factor("moment"), 1.355818, 1e-6);
  close(analyze(m).critical.dcr, analyze({ ...m, units: "US" }).critical.dcr);
  for (const invalid of [
    "{}",
    "x",
    save({ ...m, rows: -1 }),
    save(m).replace('"version": 1', '"version": 3'),
  ])
    assert.throws(() => read(invalid));
});
test("all preset combinations produce finite stresses and matched plot distances", () => {
  for (const shape of Object.keys(presets) as Model["shape"][])
    for (const position of ["Interior", "Edge", "Corner"] as const)
      for (const kind of ["Stud rails", "Stirrups", "None"] as const)
        for (const drop of [true, false]) {
          const m = {
            ...base,
            position,
            shape,
            ...presets[shape],
            kind,
            drop,
            dx: 144,
            dy: 144,
          };
          const r = analyze(m);
          for (const a of r.sections) {
            assert.ok(Number.isFinite(a.dcr));
            close(a.polar, a.ix + a.iy);
            for (const t of [0.05, 0.35, 0.63, 0.95]) {
              const p = sample(a, t);
              close(project(a, p), t);
              close(
                p.v,
                a.direct + a.slopeX * (p.x - a.x) + a.slopeY * (p.y - a.y),
              );
            }
          }
        }
});
test("reports include an overview and every active section", () => {
  const m = { ...base, drop: true };
  const pdf = report(m, analyze(m));
  assert.equal(pdf.getNumberOfPages(), 4);
  assert.ok(pdf.output().startsWith("%PDF"));
});

import { z } from "zod";
export const ids = ["support", "steel", "drop"] as const;
export type Id = (typeof ids)[number];
export const names = {
  support: "At support",
  steel: "Outside reinforcement",
  drop: "Outside drop",
};
const magnitude = z.number().min(-1e6).max(1e6);
const length = z.number().min(0.01).max(2000);
const opening = z
  .object({
    shape: z.enum(["Circle", "Rectangle"]),
    x: magnitude,
    y: magnitude,
    width: length,
    height: length,
  })
  .strict();
export type Opening = z.infer<typeof opening>;
const load = z.object({ vu: magnitude, mx: magnitude, my: magnitude }).strict();
export type Load = z.infer<typeof load>;
export const schema = load
  .extend({
    openings: z.array(opening).max(24).default([]),
    name: z.string().max(60),
    units: z.enum(["US", "SI"]),
    edition: z.enum(["19", "25"]),
    shape: z.enum(["Square", "Rectangle", "Circle", "Wall end"]),
    position: z.enum(["Interior", "Edge", "Corner"]),
    width: length,
    height: length,
    h: length,
    d: length,
    fc: z.number().min(2500).max(20000),
    drop: z.boolean(),
    dx: length,
    dy: length,
    extra: length,
    kind: z.enum(["None", "Stud rails", "Stirrups"]),
    rows: z.number().int().min(2).max(40),
    nx: z.number().int().min(1).max(16),
    ny: z.number().int().min(1).max(16),
    inset: z.number().min(0).max(500),
    diameter: length,
    spacing: length,
    first: length,
    fy: z.number().min(10000).max(100000),
    qualified: z.boolean(),
    overrides: z
      .object({
        support: load.optional(),
        steel: load.optional(),
        drop: load.optional(),
      })
      .strict(),
  })
  .strict();
export type Model = z.infer<typeof schema>;
export const base: Model = {
  openings: [],
  name: "Interior column",
  units: "US",
  edition: "25",
  shape: "Square",
  position: "Interior",
  width: 20,
  height: 28,
  h: 10,
  d: 8,
  fc: 5000,
  drop: false,
  dx: 108,
  dy: 108,
  extra: 4,
  kind: "Stud rails",
  nx: 3,
  ny: 3,
  diameter: 0.5,
  inset: 1,
  rows: 8,
  spacing: 4.5,
  first: 4,
  fy: 51000,
  qualified: false,
  vu: 162,
  mx: 52,
  my: 34,
  overrides: {},
};
export function save(m: Model) {
  return JSON.stringify(
    { format: "punch-conc", version: 1, inputs: m },
    null,
    2,
  );
}
export function read(data: string): Model {
  const file = z
    .object({
      format: z.literal("punch-conc"),
      version: z.literal(1),
      inputs: schema,
    })
    .parse(JSON.parse(data));
  return file.inputs;
}
const gamma = {
  ...base,
  h: 7,
  d: 5.75,
  width: 16,
  fc: 4000,
  kind: "None" as const,
  mx: 0,
  vu: 75.91,
  my: 11.52,
};
export const examples: Record<string, Model> = {
  "Circular opening · 6 in": {
    ...base,
    name: "Opening / 18 in column",
    width: 18,
    h: 14,
    d: 12.25,
    fc: 5000,
    vu: 74,
    mx: 0,
    my: 0,
    nx: 6,
    ny: 6,
    rows: 6,
    first: 4,
    spacing: 4,
    fy: 60000,
    openings: [{ shape: "Circle", x: 24, y: 0, width: 6, height: 6 }],
  },
  "Interior · StructurePoint": { ...gamma, name: "StructurePoint / Interior" },
  "Edge · StructurePoint": {
    ...gamma,
    name: "StructurePoint / Edge",
    position: "Edge",
    vu: 36.03,
    my: 69.32,
  },
  "Interior · ACI Handbook 1": {
    ...gamma,
    name: "MNL-17 / Example 1",
    edition: "19",
    width: 24,
    d: 5.6,
    fc: 5000,
    vu: 70,
    my: 20,
  },
  "Interior · JORDAHL": {
    ...base,
    name: "JORDAHL / Studrail",
    edition: "19",
    width: 20,
    d: 6.625,
    h: 8,
    fc: 4000,
    rows: 7,
    first: 3.25,
    spacing: 4.875,
    vu: 160,
    mx: 30,
    my: 30,
    inset: 0.625,
  },
  "Interior · Peikko DSA": {
    ...base,
    name: "Peikko / Select DSA",
    width: 15,
    d: 15,
    h: 17,
    fc: 5500,
    nx: 2,
    ny: 2,
    rows: 10,
    diameter: 1,
    first: 7.5,
    spacing: 7.5,
    vu: 750,
    mx: 20,
    my: 25,
    inset: 3.75,
  },
};
export const presets: Record<Model["shape"], Partial<Model>> = {
  Square: { width: 20, height: 20, nx: 3, ny: 3 },
  Rectangle: { width: 18, height: 30, nx: 3, ny: 4 },
  Circle: { width: 24, nx: 3, ny: 3 },
  "Wall end": { width: 36, height: 12, nx: 4, ny: 2, position: "Interior" },
};
const factors = {
  len: 25.4,
  force: 4.44822161526,
  moment: 1.35581794833,
  stress: 0.006894757293,
  area: 25.4 ** 2,
  inertia: 25.4 ** 4,
  number: 1,
};
export type Qty = keyof typeof factors;
export function units(m: Model) {
  const si = m.units === "SI";
  const label = si
    ? {
        len: "mm",
        force: "kN",
        moment: "kN·m",
        stress: "MPa",
        area: "mm²",
        inertia: "mm⁴",
        number: "",
      }
    : {
        len: "in",
        force: "kip",
        moment: "kip·ft",
        stress: "psi",
        area: "in²",
        inertia: "in⁴",
        number: "",
      };
  function factor(q: Qty) {
    return si ? factors[q] : 1;
  }
  function num(x: number, q: Qty = "number", digits?: number) {
    const scaled = x * factor(q);
    const v = Math.abs(scaled) < 1e-7 ? 0 : scaled;
    if (Math.abs(v) >= 1e7) return v.toExponential(4);
    return v.toLocaleString("en-US", {
      maximumFractionDigits:
        digits ??
        (q === "inertia"
          ? 0
          : q === "stress"
            ? si
              ? 3
              : 1
            : q === "len" && si
              ? 2
              : 3),
    });
  }
  return {
    label,
    factor,
    num,
    fmt: (v: number, q: Qty) => num(v, q) + " " + label[q],
  };
}
export const loadFields = [
  ["vu", "Vᵤ", "force"],
  ["mx", "Mₓ", "moment"],
  ["my", "Mᵧ", "moment"],
] as const;

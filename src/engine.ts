import { ids, names, schema, type Model, type Id, type Load } from "./model";
import {
  geometry,
  dimensions,
  properties,
  dist,
  mix,
  type P,
} from "./geometry";
import { clip, openingsFor, conflicts, inSector } from "./openings";
export const phi = 0.75;
export function analyze(m: Model) {
  const parsed = schema.safeParse(m);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    throw Error(
      issue.path.join(" / ") + " — " + issue.message + " (US base units)",
    );
  }
  const { w, h, d, edge, corner, wall, round } = dimensions(m);
  if (m.d >= m.h)
    throw Error("Effective depth must be less than the slab thickness.");
  const reinforced = m.kind !== "None",
    stud = m.kind === "Stud rails";
  if (
    reinforced &&
    !round &&
    ((m.nx > 1 && 2 * m.inset >= w) || (m.ny > 1 && 2 * m.inset >= h))
  )
    throw Error(
      "Reduce the rail end inset to keep lines within the support face.",
    );
  const holes = openingsFor(m);
  const g = geometry(m, (row) => conflicts(row, holes, m.diameter));
  if (reinforced && !g.rails.length)
    throw Error(
      "All reinforcement intersects openings. Revise the layout or select None.",
    );
  const credited = g.rails.filter(
    (row) => !holes.some((o) => o.near && inSector(row[0], o)),
  );
  if (g.steel) {
    // A sparse arrangement can leave the offset tip polygon crossing the support.
    // Each CCW outer segment must keep the loaded footprint on its left.
    const cuts = g.steel.some((q, i) => {
      if (!i) return false;
      const p = g.steel![i - 1],
        dx = q.x - p.x,
        dy = q.y - p.y;
      const clearance = dy * p.x - dx * p.y;
      const radius = round
        ? (Math.hypot(dx, dy) * w) / 2
        : (Math.abs(dy) * w + Math.abs(dx) * h) / 2;
      return clearance < radius - 1e-7;
    });
    if (cuts)
      throw Error(
        "The outside section crosses the support. Extend the reinforcement or add lines near the corners.",
      );
  }
  if (
    m.drop &&
    [...g.support, ...(g.steel ?? [])].some(
      (p) => Math.abs(p.x) > m.dx / 2 + 1e-7 || Math.abs(p.y) > m.dy / 2 + 1e-7,
    )
  )
    throw Error(
      "Enlarge the drop or shorten the reinforcement. The inner perimeters must fit entirely within the thickened slab.",
    );
  const notes: string[] = [];
  if (wall)
    notes.push(
      "Wall end uses an assumed U-section cut at the back of the engaged length. Verify the length, load share and edge analogy.",
    );
  if (corner)
    notes.push(
      "Corner uses coupled section properties and bounding dimensions. Verify moment transfer for the open section.",
    );
  if (round && edge)
    notes.push(
      "Check the truncated circular perimeter and rail arrangement at the free edge.",
    );
  if (m.drop)
    notes.push(
      "Drop assumes unchanged top steel elevation. Check projection, span limits and net loads independently.",
    );
  const root = Math.sqrt(m.fc),
    fcRoot = Math.min(100, root),
    fy = Math.min(m.fy, 60000);
  if (m.fc > 10000)
    notes.push(
      "Concrete contribution uses a capped square root of 100 in psi units.",
    );
  if (reinforced && m.fy > 60000)
    notes.push("Transverse yield strength limited to 60 ksi.");
  const av = (credited.length * Math.PI * m.diameter ** 2) / 4;
  const warnings: string[] = [];
  if (g.removed.length)
    warnings.push(
      "Removed " +
        g.removed.length +
        " intersecting " +
        (g.removed.length === 1 ? "line" : "lines") +
        ". Redetail and verify the outer section.",
    );
  if (credited.length < g.rails.length)
    warnings.push(
      "Lines with the first leg in an excluded sector receive no Av credit (" +
        (g.rails.length - credited.length) +
        ").",
    );
  if (holes.length)
    notes.push(
      "Opening projections use gross spans for moment fractions. Check remaining steel, load paths and opening trim.",
    );
  const alpha = corner ? 20 : edge ? 30 : 40;
  function section(id: Id, path: P[]) {
    const depth = id === "drop" ? m.d : d;
    const { active, gaps, gross, masks } = clip(path, holes, id === "drop");
    const props = properties(active, depth, path);
    const { b, area, x, y, jx, jy, jxy, gx, gy } = props;
    // Both moment signs are defined by the positive coordinate of increased demand.
    const transferred: Load = {
      vu: m.vu,
      mx: m.mx - (m.vu * y) / 12,
      my: m.my - (m.vu * x) / 12,
    };
    const load = m.overrides[id] ?? transferred;
    const tx = load.mx * 12000 * gx,
      ty = load.my * 12000 * gy,
      det = jx * jy - jxy * jxy;
    if (!(det > 0)) throw Error("Section geometry is degenerate.");
    const slopeX = (ty * jx - tx * jxy) / det,
      slopeY = (tx * jy - ty * jxy) / det;
    const direct = (load.vu * 1000) / area;
    const points = active.map((p) => {
      const mxTerm = (tx * (jy * (p.y - y) - jxy * (p.x - x))) / det;
      const myTerm = (ty * (jx * (p.x - x) - jxy * (p.y - y))) / det;
      return {
        ...p,
        mxTerm,
        myTerm,
        v: direct + slopeX * (p.x - x) + slopeY * (p.y - y),
      };
    });
    if (!Number.isFinite(det) || !Number.isFinite(direct))
      throw Error(
        "Openings leave no two-dimensional resisting section. Revise the layout.",
      );
    const min = points.reduce((a, p) => (p.v < a.v ? p : a)),
      max = points.reduce((a, p) => (p.v > a.v ? p : a));
    const peak = Math.abs(min.v) > Math.abs(max.v) ? min : max;
    const demand = Math.abs(peak.v);
    const ratio = id === "drop" ? m.dx / m.dy : w / h,
      beta = Math.max(ratio, 1 / ratio);
    const inner = id === "support" && reinforced;
    const vs = inner ? (av * fy) / (b * m.spacing) : 0;
    const size = Math.min(1, Math.sqrt(2 / (1 + depth / 10)));
    if (inner) {
      if (m.first > d / 2 + 1e-8) warnings.push("First line exceeds d/2.");
      const limit = stud && demand <= phi * 6 * root ? 0.75 : 0.5;
      if (m.spacing > d * limit + 1e-8)
        warnings.push("Row spacing exceeds " + limit + "d.");
      if (!stud && d < Math.max(6, 16 * m.diameter))
        warnings.push(
          "Stirrups require d of at least 6 in and 16 bar diameters.",
        );
      if (stud && vs < 2 * root)
        warnings.push("Stud area per unit spacing is below §22.6.8.3.");
      const first = g.rails.map((r) => r[0]);
      // Place the angle cut on a free face so a large active gap is never discarded.
      const start = corner ? (-3 * Math.PI) / 4 : -Math.PI;
      const angle = (p: P) =>
        (Math.atan2(p.y, p.x) - start + 2 * Math.PI) % (2 * Math.PI);
      first.sort((a, b) => angle(a) - angle(b));
      const gaps = first
        .map((p, i) => dist(p, first.at(i - 1)!))
        .slice(edge ? 1 : 0)
        .sort((a, b) => b - a);
      if (gaps[0] > 2 * d + 1e-8)
        warnings.push("First-line transverse spacing exceeds 2d.");
      if (
        gaps.at(-1)! <= m.diameter ||
        m.spacing <= m.diameter ||
        m.first <= m.diameter / 2
      )
        warnings.push("Check overlapping bars or insufficient clearance.");
      if (round && m.nx === 1)
        warnings.push("Check distribution of radial lines around the column.");
    }
    const lambda =
      inner && m.qualified && vs >= 2 * root && !warnings.length ? 1 : size;
    const concreteOnly =
      fcRoot * size * Math.min(4, 2 + 4 / beta, 2 + (alpha * depth) / b);
    let vc = concreteOnly;
    if (inner)
      vc =
        fcRoot *
        lambda *
        (stud ? Math.min(3, 2 + 4 / beta, 2 + (alpha * depth) / b) : 2);
    if (id === "steel") vc = 2 * lambda * fcRoot;
    const cap = inner ? phi * (stud ? 8 : 6) * root : null;
    const capacity = Math.min(phi * (vc + vs), cap ?? Infinity);
    return {
      ...props,
      gaps,
      gross,
      path,
      masks,
      det,
      tx,
      ty,
      id,
      name: names[id],
      points,
      load,
      transferred,
      direct,
      slopeX,
      slopeY,
      min,
      max,
      peak,
      demand,
      alpha,
      beta,
      lambda,
      vc,
      vs,
      cap,
      capacity,
      dcr: demand / capacity,
      concreteOnly,
      overridden: !!m.overrides[id],
    };
  }
  const sections = ids.flatMap((id) => (g[id] ? [section(id, g[id]!)] : []));
  const critical = sections.reduce((a, b) => (a.dcr >= b.dcr ? a : b));
  return {
    sections,
    critical,
    notes,
    warnings,
    rails: g.rails,
    av,
    holes,
    removed: g.removed,
    credited: credited.length,
  };
}
export type Result = ReturnType<typeof analyze>;
export type Section = Result["sections"][number];
export function sample(section: Section, t: number) {
  const points = section.points,
    s = Math.max(0, Math.min(1, t)) * section.gross;
  const i = points.findIndex((p, i) => i > 0 && p.s >= s);
  const a = points[i < 0 ? points.length - 2 : i - 1],
    b = points[i < 0 ? points.length - 1 : i];
  const point = (p: typeof a) => ({
    x: p.x,
    y: p.y,
    v: p.v,
    s: p.s,
    run: p.run,
  });
  if (s <= points[0].s) return point(points[0]);
  if (s >= points.at(-1)!.s) return point(points.at(-1)!);
  if (a.run !== b.run) return point(s - a.s < b.s - s ? a : b);
  const f = (s - a.s) / (b.s - a.s);
  return { ...mix(a, b, f), v: a.v + f * (b.v - a.v), s, run: a.run };
}
export function project(section: Section, p: P) {
  let best = Infinity,
    t = 0;
  section.points.slice(1).forEach((b, i) => {
    const a = section.points[i],
      l = b.s - a.s;
    if (a.run !== b.run) return;
    const f = Math.max(
      0,
      Math.min(
        1,
        ((b.x - a.x) * (p.x - a.x) + (b.y - a.y) * (p.y - a.y)) / l ** 2,
      ),
    );
    const distance = dist(mix(a, b, f), p);
    if (distance < best) {
      best = distance;
      t = (a.s + l * f) / section.gross;
    }
  });
  return t;
}

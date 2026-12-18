import type { Model } from "./model";
export type P = { x: number; y: number };
export const pt = (x: number, y: number): P => ({ x, y });
export const dist = (a: P, b: P) => Math.hypot(a.x - b.x, a.y - b.y);
export const mix = (a: P, b: P, t: number) =>
  pt(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t);
export function dimensions(m: Model) {
  const wall = m.shape === "Wall end",
    round = m.shape === "Circle";
  const w = m.width,
    h = round || m.shape === "Square" ? w : m.height;
  const edge = wall || m.position !== "Interior",
    corner = !wall && m.position === "Corner";
  const left = edge ? -w / 2 : -Infinity,
    bottom = corner ? -h / 2 : -Infinity;
  const d = m.d + (m.drop ? m.extra : 0);
  return { w, h, d, left, bottom, edge, corner, round, wall };
}
// CCW hull, deleting collinear points before constructing support lines.
export function hull(input: P[]) {
  const sorted = [...input].sort((a, b) => a.x - b.x || a.y - b.y);
  function half(points: P[]) {
    const out: P[] = [];
    for (const p of points) {
      while (out.length >= 2) {
        const b = out.at(-1)!,
          a = out.at(-2)!;
        if ((b.x - a.x) * (p.y - b.y) - (b.y - a.y) * (p.x - b.x) > 1e-8) break;
        out.pop();
      }
      out.push(p);
    }
    return out.slice(0, -1);
  }
  return [...half(sorted), ...half(sorted.reverse())];
}
function offset(points: P[], r: number) {
  const normal = points.map((a, i) => {
    const b = points[(i + 1) % points.length],
      l = dist(a, b);
    return pt((b.y - a.y) / l, (a.x - b.x) / l);
  });
  return points.map((p, i) => {
    const n = normal[i],
      k = normal.at(i - 1)!,
      f = r / (1 + n.x * k.x + n.y * k.y);
    return pt(p.x + (n.x + k.x) * f, p.y + (n.y + k.y) * f);
  });
}
function trim(points: P[], left: number, bottom: number) {
  let loop = points;
  for (const [axis, limit] of [
    ["x", left],
    ["y", bottom],
  ] as const) {
    if (!isFinite(limit)) continue;
    const result: P[] = [];
    for (const [i, p] of loop.entries()) {
      const q = loop.at(i - 1)!;
      if (p[axis] > limit !== q[axis] > limit)
        result.push(mix(q, p, (limit - q[axis]) / (p[axis] - q[axis])));
      if (p[axis] > limit) result.push(p);
    }
    loop = result;
  }
  // Start following any omitted free faces. The active sides form one open path.
  const active = loop.map((p, i) => {
    const q = loop[(i + 1) % loop.length];
    return (
      dist(p, q) > 1e-7 &&
      Math.max(p.x, q.x) > left + 1e-7 &&
      Math.max(p.y, q.y) > bottom + 1e-7
    );
  });
  if (!active.some(Boolean))
    throw Error("No active perimeter. Check the support dimensions.");
  // A circle at two free edges may also leave a short arc in the isolated
  // corner. Never stitch it to the resisting arc across either free edge.
  const paths: P[][] = [];
  for (let start = 0; start < loop.length; start++) {
    if (!active[start] || active.at(start - 1)) continue;
    const run = [loop[start]];
    for (let i = start; active[i % loop.length]; i++)
      run.push(loop[(i + 1) % loop.length]);
    paths.push(run);
  }
  if (paths.length) {
    const length = (run: P[]) =>
      run.slice(1).reduce((sum, p, i) => sum + dist(p, run[i]), 0);
    return paths.reduce((a, b) => (length(a) > length(b) ? a : b));
  }
  const start = loop.reduce(
    (k, p, i) =>
      p.y < loop[k].y - 1e-7 ||
      (Math.abs(p.y - loop[k].y) < 1e-7 && p.x < loop[k].x)
        ? i
        : k,
    0,
  );
  return [...loop.slice(start), ...loop.slice(0, start + 1)];
}
export const rect = (w: number, h: number) => [
  pt(-w / 2, -h / 2),
  pt(w / 2, -h / 2),
  pt(w / 2, h / 2),
  pt(-w / 2, h / 2),
];
const range = (n: number) => Array.from({ length: n }, (_, i) => i);
export function geometry(m: Model, omit: (row: P[]) => boolean = () => false) {
  const { w, h, d, round, left, bottom, edge, corner } = dimensions(m);
  const circle = (r: number, n: number) =>
    range(n).map((i) =>
      pt(
        r * Math.cos((i * 2 * Math.PI) / n),
        r * Math.sin((i * 2 * Math.PI) / n),
      ),
    );
  const support = trim(
    round ? circle((w + d) / 2, 360) : rect(w + d, h + d),
    left,
    bottom,
  );
  const drop = m.drop ? trim(rect(m.dx + m.d, m.dy + m.d), left, bottom) : null;
  const rails: P[][] = [],
    removed: P[][] = [];
  if (m.kind !== "None") {
    function rail(p: P, v: P) {
      const row = range(m.rows).map((i) => {
        const t = m.first + m.spacing * i;
        return pt(p.x + t * v.x, p.y + t * v.y);
      });
      if (row.every((q) => q.x >= left && q.y >= bottom))
        (omit(row) ? removed : rails).push(row);
    }
    if (round) {
      for (const v of circle(1, 4 * m.nx))
        rail(pt((v.x * w) / 2, (v.y * w) / 2), v);
    } else {
      const coords = (l: number, n: number) =>
        range(n).map((i) =>
          n === 1 ? 0 : (l - 2 * m.inset) * (i / (n - 1) - 0.5),
        );
      for (const x of coords(w, m.nx)) {
        rail(pt(x, h / 2), pt(0, 1));
        if (!corner) rail(pt(x, -h / 2), pt(0, -1));
      }
      for (const y of coords(h, m.ny)) {
        rail(pt(w / 2, y), pt(1, 0));
        if (!edge) rail(pt(-w / 2, y), pt(-1, 0));
      }
    }
  }
  let steel: P[] | null = null;
  if (rails.length) {
    const tips = rails.map((r) => r.at(-1)!);
    const anchors = [...tips];
    if (edge) {
      anchors.push(pt(left, Math.max(...tips.map((t) => t.y))));
      if (!corner) anchors.push(pt(left, Math.min(...tips.map((t) => t.y))));
    }
    if (corner)
      anchors.push(
        pt(left, bottom),
        pt(Math.max(...tips.map((t) => t.x)), bottom),
      );
    const poly = hull(anchors);
    if (poly.length < 3)
      throw Error("Add more reinforcement lines to form an outer section.");
    steel = trim(offset(poly, d / 2), left, bottom);
  }
  return { support, drop, steel, rails, removed };
}
export function properties(
  path: (P & { run: number; s: number })[],
  d: number,
  grossPath: P[],
) {
  let b = 0,
    x = 0,
    y = 0;
  const legs = path.slice(1).flatMap((q, i) => {
    if (q.run !== path[i].run) return [];
    const p = path[i],
      l = dist(p, q),
      mid = mix(p, q, 0.5);
    b += l;
    x += mid.x * l;
    y += mid.y * l;
    return [{ p, q, mid, l, dx: q.x - p.x, dy: q.y - p.y }];
  });
  x /= b;
  y /= b;
  let ix = 0,
    iy = 0,
    ixy = 0,
    jx = 0,
    jy = 0,
    jxy = 0;
  const segments = legs.map(({ p, q, mid, l, dx, dy }) => {
    const a = d * l,
      rx = mid.x - x,
      ry = mid.y - y;
    const sx = a * (ry ** 2 + dy ** 2 / 12),
      sy = a * (rx ** 2 + dx ** 2 / 12),
      sxy = a * (rx * ry + (dx * dy) / 12);
    ix += sx;
    iy += sy;
    ixy += sxy;
    // ACI strip torsion adds the through-depth term projected along each segment.
    const f = d ** 3 / (12 * l);
    jx += f * dy * dy;
    jy += f * dx * dx;
    jxy += f * dx * dy;
    return { p, q, l, ix: sx, iy: sy, ixy: sxy };
  });
  const span = (axis: "x" | "y") =>
    Math.max(...grossPath.map((p) => p[axis])) -
    Math.min(...grossPath.map((p) => p[axis]));
  const gamma = (ratio: number) => 1 - 1 / (1 + (2 / 3) * Math.sqrt(ratio));
  const bx = span("x"),
    by = span("y");
  return {
    d,
    b,
    x,
    y,
    area: b * d,
    ix,
    iy,
    ixy,
    polar: ix + iy,
    segments,
    jx: jx + ix,
    jy: jy + iy,
    jxy: jxy + ixy,
    bx,
    by,
    gx: gamma(by / bx),
    gy: gamma(bx / by),
  };
}

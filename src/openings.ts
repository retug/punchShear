import { dimensions, dist, mix, pt, rect, type P } from "./geometry";
import type { Model, Opening } from "./model";

const eps = 1e-9;
export const degrees = 180 / Math.PI;
export const polar = (r: number, theta: number) =>
  pt(r * Math.cos(theta), r * Math.sin(theta));
export function outline(o: Opening) {
  const path =
    o.shape === "Circle"
      ? Array.from({ length: 80 }, (_, i) =>
          polar(o.width / 2, (2 * Math.PI * i) / 80),
        )
      : rect(o.width, o.height);
  return path.map((p) => pt(o.x + p.x, o.y + p.y));
}
function clearance(o: Opening, w: number, h: number, round = false) {
  const r = o.shape === "Circle" ? o.width / 2 : 0;
  const dx = round ? 0 : w / 2,
    dy = round ? 0 : h / 2;
  const ox = r ? 0 : o.width / 2,
    oy = r ? 0 : o.height / 2;
  return (
    Math.hypot(
      Math.max(0, Math.abs(o.x) - dx - ox),
      Math.max(0, Math.abs(o.y) - dy - oy),
    ) -
    r -
    (round ? w / 2 : 0)
  );
}
export function openingsFor(m: Model) {
  const { w, h, round, left, bottom } = dimensions(m);
  return m.openings.map((o, i) => {
    const gap = clearance(o, w, h, round);
    if (gap <= eps)
      throw Error("Opening " + (i + 1) + " must be clear of the support.");
    if (
      o.x - o.width / 2 <= left ||
      o.y - (o.shape === "Circle" ? o.width : o.height) / 2 <= bottom
    )
      throw Error(
        "Opening " +
          (i + 1) +
          " reaches a free edge or the wall cut. Move it inside the slab.",
      );
    const radius = Math.hypot(o.x, o.y),
      theta = Math.atan2(o.y, o.x);
    const boundary = outline(o);
    // Unwrap the corner bearings relative to the center, including across -pi/pi.
    const angle = boundary.map((p) =>
      Math.atan2(o.x * p.y - o.y * p.x, o.x * p.x + o.y * p.y),
    );
    const start =
      theta +
      (o.shape === "Circle"
        ? -Math.asin(o.width / (2 * radius))
        : Math.min(...angle));
    const end =
      theta +
      (o.shape === "Circle"
        ? Math.asin(o.width / (2 * radius))
        : Math.max(...angle));
    const limit = 4 * (m.h + (m.drop ? m.extra : 0)),
      dropGap = m.drop ? Math.max(0, clearance(o, m.dx, m.dy)) : Infinity;
    const near = gap < limit - eps;
    const dropNear = near || dropGap < 4 * m.h - eps;
    return {
      o,
      index: i + 1,
      boundary,
      radius,
      theta,
      start,
      end,
      gap,
      limit,
      dropGap,
      near,
      dropNear,
    };
  });
}
export type Shadow = ReturnType<typeof openingsFor>[number];
export function inSector(p: P, a: Shadow) {
  const angle = Math.atan2(p.y, p.x) - a.theta;
  const t = Math.atan2(Math.sin(angle), Math.cos(angle)) + a.theta;
  return t >= a.start - eps && t <= a.end + eps;
}
// Segment parameters where a straight member enters or leaves an actual void.
function intersect(a: P, b: P, o: Opening, pad = 0) {
  const dx = b.x - a.x,
    dy = b.y - a.y,
    px = a.x - o.x,
    py = a.y - o.y;
  let lo = 0,
    hi = 1;
  if (o.shape === "Circle") {
    const l2 = dx * dx + dy * dy;
    const t = -(px * dx + py * dy) / l2;
    const r2 =
      (o.width / 2 + pad) ** 2 - (px + t * dx) ** 2 - (py + t * dy) ** 2;
    if (r2 < 0) return [];
    lo = Math.max(0, t - Math.sqrt(r2 / l2));
    hi = Math.min(1, t + Math.sqrt(r2 / l2));
  } else
    for (const [p, d, w] of [
      [px, dx, o.width],
      [py, dy, o.height],
    ]) {
      const r = w / 2 + pad;
      if (Math.abs(d) < eps) {
        if (Math.abs(p) > r) return [];
        continue;
      }
      const t1 = (-r - p) / d,
        t2 = (r - p) / d;
      lo = Math.max(lo, Math.min(t1, t2));
      hi = Math.min(hi, Math.max(t1, t2));
    }
  return lo <= hi ? [lo, hi] : [];
}
export function conflicts(rail: P[], openings: Shadow[], diameter: number) {
  return openings.some(
    (a) => intersect(rail[0], rail.at(-1)!, a.o, diameter / 2).length > 0,
  );
}
export type Node = P & { s: number; run: number };
export function clip(path: P[], openings: Shadow[], drop: boolean) {
  const active: Node[] = [];
  const gaps: { a: Node; b: Node }[] = [];
  const masks = openings.filter((o) => (drop ? o.dropNear : o.near));
  const others = openings.filter((o) => !masks.includes(o));
  const rays = masks.flatMap((o) => [polar(1, o.start), polar(1, o.end)]);
  const cross = (p: P, q: P) => p.x * q.y - p.y * q.x;
  let gross = 0,
    run = 0,
    broken = true;
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1],
      b = path[i],
      l = dist(a, b);
    const cuts = [0, 1];
    for (const ray of rays) {
      const u = cross(ray, a),
        v = cross(ray, b);
      if (u * v >= 0) continue;
      const t = u / (u - v),
        p = mix(a, b, t);
      if (p.x * ray.x + p.y * ray.y > 0) cuts.push(t);
    }
    // A distant opening can still physically cut an unusually long outer section.
    for (const { o } of others) cuts.push(...intersect(a, b, o));
    cuts.sort((x, y) => x - y);
    for (let j = 1; j < cuts.length; j++) {
      const t0 = cuts[j - 1],
        t1 = cuts[j];
      if ((t1 - t0) * l < eps) continue;
      const mid = mix(a, b, (t0 + t1) / 2);
      const excluded =
        masks.some((sh) => inSector(mid, sh)) ||
        others.some(({ o }) =>
          o.shape === "Circle"
            ? dist(mid, o) <= o.width / 2
            : Math.abs(mid.x - o.x) <= o.width / 2 &&
              Math.abs(mid.y - o.y) <= o.height / 2,
        );
      if (!excluded && broken) run++;
      const node = (t: number) => ({ ...mix(a, b, t), s: gross + l * t, run });
      if (excluded) {
        gaps.push({ a: node(t0), b: node(t1) });
        broken = true;
      } else {
        if (broken) active.push(node(t0));
        active.push(node(t1));
        broken = false;
      }
    }
    gross += l;
  }
  if (!active.length)
    throw Error(
      "Openings eliminate the entire critical section. Revise the opening layout.",
    );
  return { active, gaps, gross, path, masks };
}

import { sample, type Section } from "./engine";
import { dist, type P } from "./geometry";
import { units, type Model } from "./model";

export const positive = "#be4120",
  negative = "#155fc1",
  neutral = "#40536c";
export function ink(v: number) {
  return v > 0 ? positive : v < 0 ? negative : neutral;
}
export function signed(m: Model, v: number, withUnit = false) {
  const u = units(m);
  const n = Math.abs(v) * u.factor("stress");
  const value =
    n < 1e-9
      ? "0"
      : (v > 0 ? "+" : "−") +
        (n < (m.units === "SI" ? 0.001 : 0.1)
          ? Number(n.toPrecision(2)).toString()
          : u.num(Math.abs(v), "stress"));
  return value + (withUnit ? " " + u.label.stress : "");
}
export function stressRange(...sections: Section[]) {
  const lo = Math.min(0, ...sections.map((s) => s.min.v)),
    hi = Math.max(0, ...sections.map((s) => s.max.v));
  const span = hi - lo;
  return (v: number) => (span ? (v - lo) / span : 0.5);
}
export function ratio(v: number, reference: number) {
  return reference > 0 ? v / reference : 0;
}
export type Station = ReturnType<typeof sample>;
// Include all straight corners, extrema, endpoints, exact zero crossings and
// a bounded number of samples along curved or long straight faces.
export function stations(s: Section, count = 32) {
  const curved = s.points.length > 80;
  const out: Station[] = [s.points[0]];
  for (let i = 1; i < s.points.length; i++) {
    const a = s.points[i - 1],
      b = s.points[i];
    if (a.run !== b.run) {
      out.push(a, b);
      continue;
    }
    if (a.v * b.v < 0) {
      const t = -a.v / (b.v - a.v);
      out.push({
        x: a.x + t * (b.x - a.x),
        y: a.y + t * (b.y - a.y),
        s: a.s + t * (b.s - a.s),
        v: 0,
        run: a.run,
      });
    }
    if (!curved) {
      const n = Math.max(1, Math.round(((b.s - a.s) / s.gross) * count));
      for (let j = 1; j < n; j++)
        out.push(sample(s, (a.s + ((b.s - a.s) * j) / n) / s.gross));
      out.push(b);
    }
  }
  if (curved) {
    for (let i = 1; i < count; i++) out.push(sample(s, i / count));
    out.push(s.min, s.max, s.points.at(-1)!);
  }
  return out
    .sort((a, b) => a.s - b.s)
    .filter((p, i, list) => i === 0 || p.s - list[i - 1].s > 1e-8 * s.gross);
}
// The plan display uses the outward unit normal of a CCW path.
// Use the bisector at vertices and a one-sided tangent at free ends.
export function normal(s: Section, p: Station) {
  const t = p.s / s.gross,
    closed = dist(s.points[0], s.points.at(-1)!) < 1e-7;
  const at = (v: number) => sample(s, closed ? (v + 1) % 1 : v);
  const a = at(t - 1e-5),
    b = at(t + 1e-5);
  const len = dist(a, b) || 1;
  return { x: (b.y - a.y) / len, y: (a.x - b.x) / len };
}
export function tip(s: Section, p: Station, length: number, plan: boolean) {
  if (!plan) return { x: p.x, y: p.y, z: length };
  const n = normal(s, p);
  return { x: p.x + length * n.x, y: p.y + length * n.y, z: 0 };
}

type Project = (x: number, y: number, z: number) => P;
type Mark = { p: Station; a: P; b: P };
export function diagram(
  canvas: HTMLCanvasElement,
  m: Model,
  s: Section,
  reference: number,
  plan: boolean,
  amplitude: number,
) {
  const ctx = canvas.getContext("2d")!;
  const points = stations(s);
  let arrows: Mark[] = [];
  function draw(project: Project, cursor: Station | null) {
    const w = canvas.clientWidth,
      h = canvas.clientHeight,
      dpr = Math.min(2, devicePixelRatio);
    if (!w || !h) return;
    if (
      canvas.width !== Math.round(w * dpr) ||
      canvas.height !== Math.round(h * dpr)
    ) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    const locate = (p: Station): Mark => {
      const q = tip(s, p, amplitude * ratio(p.v, reference), plan);
      return { p, a: project(p.x, p.y, 0), b: project(q.x, q.y, q.z) };
    };
    arrows = points.map(locate);
    function path(points: P[], color: string, width = 0) {
      ctx.beginPath();
      ctx.moveTo(points[0].x, points[0].y);
      for (const pt of points.slice(1)) ctx.lineTo(pt.x, pt.y);
      if (width) {
        ctx.strokeStyle = color;
        ctx.lineWidth = width;
        ctx.stroke();
      } else {
        ctx.fillStyle = color;
        ctx.fill();
      }
    }
    if (!plan) {
      arrows.slice(1).forEach((q, i) => {
        const p = arrows[i],
          c = ink(p.p.v + q.p.v);
        if (p.p.run !== q.p.run) return;
        path([p.a, q.a, q.b, p.b], c + "24");
        path([p.b, q.b], c, 1.3);
      });
    }
    for (const run of new Set(arrows.map((a) => a.p.run))) {
      const base = arrows.filter((a) => a.p.run === run).map((a) => a.a);
      path(base, "#ffffffcf", 3.6);
      path(base, neutral, 1.6);
    }
    function arrow({ p, a, b }: Mark, highlight = false) {
      const len = dist(a, b);
      if (len < 0.5) return;
      const dx = (b.x - a.x) / len,
        dy = (b.y - a.y) / len;
      const head = Math.min(highlight ? 10 : 8, len * 0.48),
        c = highlight ? "#14273f" : ink(p.v);
      const tail = { x: b.x - head * dx, y: b.y - head * dy };
      const side = (f: number) => ({
        x: tail.x - f * head * 0.42 * dy,
        y: tail.y + f * head * 0.42 * dx,
      });
      const mid = { x: (b.x + tail.x) * 0.5, y: (b.y + tail.y) * 0.5 };
      path([a, mid], "#ffffffa6", highlight ? 4.5 : 3.1);
      path([a, mid], c, highlight ? 2.6 : 1.7);
      path([side(1), b, side(-1)], c);
    }
    const drawn: Mark[] = [];
    for (const mark of arrows) {
      if (drawn.some((q) => dist(q.a, mark.a) < 7 && dist(q.b, mark.b) < 9))
        continue;
      drawn.push(mark);
      arrow(mark);
    }
    if (s.demand > 0)
      for (const { a, p } of arrows)
        if (p.v === 0) {
          ctx.beginPath();
          ctx.arc(a.x, a.y, 3.5, 0, Math.PI * 2);
          ctx.fillStyle = "white";
          ctx.fill();
          ctx.lineWidth = 1.6;
          ctx.strokeStyle = neutral;
          ctx.stroke();
        }
    const labels: { x: number; y: number; width: number }[] = [];
    function label(mark: Mark, featured = false) {
      const { p, b, a } = mark;
      if (b.x < 0 || b.x > w || b.y < 0 || b.y > h) return;
      const txt = signed(m, p.v, featured);
      ctx.font =
        (featured ? "bold 12" : "600 11") + 'px "Inter Variable", sans-serif';
      const width = Math.ceil(ctx.measureText(txt).width) + 14;
      const dir = b.y > a.y ? 1 : -1;
      const sign = b.x > w / 2 ? 1 : -1;
      const options = [
        [0, dir * 18],
        [sign * (width / 2 + 11), dir * 7],
        [-sign * (width / 2 + 11), dir * 7],
        [0, -dir * 19],
        [sign * (width / 2 + 11), dir * 29],
        [0, dir * 41],
      ];
      for (const [dx, dy] of options) {
        const x = Math.max(
            width / 2 + 2,
            Math.min(w - width / 2 - 2, b.x + dx),
          ),
          y = b.y + dy;
        if (
          y < 12 ||
          y > h - 12 ||
          (x + width / 2 > w - 57 && Math.abs(y - h / 2) < 60)
        )
          continue;
        if (
          labels.some(
            (l) =>
              Math.abs(x - l.x) < (l.width + width) / 2 + 5 &&
              Math.abs(y - l.y) < 26,
          )
        )
          continue;
        if (
          !featured &&
          drawn.some(
            (q) =>
              q.p !== p &&
              Math.abs(q.b.x - x) < width / 2 + 1 &&
              Math.abs(q.b.y - y) < 12,
          )
        )
          continue;
        const c = featured ? "#172f48" : ink(p.v);
        path([b, { x, y }], c, 1);
        ctx.beginPath();
        ctx.roundRect(x - width / 2, y - 10, width, 20, 5);
        ctx.fillStyle = featured ? c : "#fffffffa";
        ctx.fill();
        ctx.lineWidth = 1;
        ctx.strokeStyle = c + "66";
        ctx.stroke();
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillStyle = featured ? "white" : c;
        ctx.fillText(txt, x, y + 0.5);
        labels.push({ x, y, width });
        return;
      }
    }
    const focus = locate(cursor ?? s.peak);
    if (cursor) arrow(focus, true);
    ctx.beginPath();
    ctx.arc(focus.b.x, focus.b.y, 3.4, 0, Math.PI * 2);
    ctx.fillStyle = "#14273f";
    ctx.fill();
    label(focus, true);
    if (s.min.v === s.max.v) return;
    const candidates = [
      s.min,
      s.max,
      ...(s.points.length < 15 ? s.points : []),
      ...Array.from({ length: 8 }, (_, i) => sample(s, i / 8)),
    ];
    const used = [focus.p];
    for (const p of candidates) {
      if (labels.length >= (w > 550 ? 7 : 4)) break;
      if (used.some((q) => dist(p, q) < s.gross * 0.065)) continue;
      const mark = arrows.reduce((best, q) =>
        dist(q.p, p) < dist(best.p, p) ? q : best,
      );
      if (used.some((q) => dist(mark.p, q) < s.gross * 0.055)) continue;
      label(mark);
      used.push(mark.p);
    }
  }
  function hit(p: P) {
    let best = 7,
      t: number | null = null;
    function check(a: P, b: P, s0: number, s1: number) {
      const dx = b.x - a.x,
        dy = b.y - a.y;
      const k = Math.max(
        0,
        Math.min(
          1,
          ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1),
        ),
      );
      const d = Math.hypot(p.x - a.x - k * dx, p.y - a.y - k * dy);
      if (d < best) {
        best = d;
        t = (s0 + k * (s1 - s0)) / s.gross;
      }
    }
    arrows.forEach(({ p: q, a, b }, i) => {
      check(a, b, q.s, q.s);
      if (i > 0) {
        const prev = arrows[i - 1];
        if (prev.p.run !== q.run) return;
        check(prev.a, a, prev.p.s, q.s);
        if (!plan) check(prev.b, b, prev.p.s, q.s);
      }
    });
    return t;
  }
  return { draw, hit };
}

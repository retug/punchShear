import type { Model } from "./model";
import type { Section, Result } from "./engine";
import { dimensions } from "./geometry";
import { degrees } from "./openings";
export type Row = [string, string, string, string];
export type Step = { title: string; ref: string; rows: Row[] };

export function steps(m: Model, r: Result, s: Section): Step[] {
  // Build formulas only from trusted constants and validated numeric values.
  const f = (v: number) => {
    if (Math.abs(v) < 1e-12) return "0";
    const [n, e] = Number(v.toPrecision(6)).toString().split("e");
    return e ? n + "\\times10^{" + Number(e) + "}" : n;
  };
  const pair = (a: number, b: number) => "(" + f(a) + "," + f(b) + ")";
  const div = (a: string, b: string) => "\\frac{" + a + "}{" + b + "}";
  const min = (a: string[]) => "\\min\\left(" + a.join(",\\;") + "\\right)";
  const times = (...v: number[]) =>
    v.map((x) => (x < 0 ? "(" + f(x) + ")" : f(x))).join("\\cdot ");
  const dim = (x: number, u: string) => f(x) + "\\;\\mathrm{" + u + "}";
  const len = (v: number) => dim(v, "in");
  const psi = (v: number) => dim(v, "psi");
  const inertia = (v: number) => dim(v, "in^4");
  const data: Step[] = [];
  const group = (title: string, ref: string, rows: Row[]) =>
    data.push({ title, ref, rows });
  const drop = m.drop && s.id !== "drop";
  const { w, h } = dimensions(m);
  const width = s.id === "drop" ? m.dx : w,
    height = s.id === "drop" ? m.dy : h;
  const lines = r.credited;
  const inner = s.id === "support" && m.kind !== "None";
  const studs = m.kind === "Stud rails";
  const root = Math.min(100, Math.sqrt(m.fc));
  const fy = Math.min(m.fy, 60000);
  const a = inner && studs ? 3 : 4;
  const limited = s.id === "steel" || (inner && !studs);
  const x = s.peak.x - s.x,
    y = s.peak.y - s.y;
  const size = Math.min(1, Math.sqrt(2 / (1 + s.d / 10)));
  const sum = (terms: number[]) =>
    terms.length > 6
      ? f(terms[0]) + "+\\cdots+(" + f(terms.at(-1)!) + ")"
      : terms.map((x) => (x < 0 ? "(" + f(x) + ")" : f(x))).join("+");
  const geometry: Row[] = [
    [
      "d",
      drop ? "d_{slab}+h_{add}" : "d_{slab}",
      drop ? f(m.d) + "+" + f(m.extra) : f(m.d),
      len(s.d),
    ],
    ["b_g", "\\sum L_{gross}", f(s.gross), len(s.gross)],
  ];
  if (r.holes.length) {
    geometry.push([
      "4h",
      "4\\, h_{local}",
      times(4, m.h + (drop ? m.extra : 0)),
      len(4 * (m.h + (drop ? m.extra : 0))),
    ]);
    for (const o of r.holes) {
      const k = o.index;
      geometry.push([
        "r_{" + k + "}",
        "\\sqrt{x_o^2+y_o^2}",
        "\\sqrt{(" + f(o.o.x) + ")^2+(" + f(o.o.y) + ")^2}",
        len(o.radius),
      ]);
      geometry.push([
        "\\theta_{" + k + ",\\pm}",
        o.o.shape === "Circle"
          ? "\\theta_c\\pm\\sin^{-1}\\!\\left(\\frac{D}{2r}\\right)"
          : "(\\min\\theta_{corner},\\max\\theta_{corner})",
        o.o.shape === "Circle"
          ? f(o.theta * degrees) +
            "^\\circ\\pm\\sin^{-1}\\!\\left(" +
            div(f(o.o.width), times(2, o.radius)) +
            "\\right)"
          : "\\operatorname{atan2}(y_i,x_i)",
        pair(o.start * degrees, o.end * degrees) + "^\\circ",
      ]);
    }
    geometry.push([
      "b_{ex}",
      "\\operatorname{length}\\left(\\bigcup_i E_i\\right)",
      s.gaps.length ? sum(s.gaps.map((g) => g.b.s - g.a.s)) : "0",
      len(s.gross - s.b),
    ]);
  }
  geometry.push(
    ["b_0", "b_g-b_{ex}", f(s.gross) + "-" + f(s.gross - s.b), len(s.b)],
    ["A_c", "b_0d", times(s.b, s.d), dim(s.area, "in^2")],
  );
  group("Effective critical perimeter", "§§22.6.2, 22.6.4", geometry);
  const sx = s.segments.map((v) => v.ix),
    sy = s.segments.map((v) => v.iy);
  group("Centroid and section properties", "Effective segments", [
    [
      "(\\bar x,\\bar y)",
      "\\frac{\\sum_i L_i(x_{mi},y_{mi})}{b_0}",
      div(pair(s.b * s.x, s.b * s.y), f(s.b)),
      pair(s.x, s.y) + "\\;\\mathrm{in}",
    ],
    [
      "I_x",
      "\\sum_i dL_i[(y_{mi}-\\bar y)^2+\\Delta y_i^2/12]",
      sum(sx),
      inertia(s.ix),
    ],
    [
      "I_y",
      "\\sum_i dL_i[(x_{mi}-\\bar x)^2+\\Delta x_i^2/12]",
      sum(sy),
      inertia(s.iy),
    ],
    [
      "I_{xy}",
      "\\sum_i dL_i[(x_{mi}-\\bar x)(y_{mi}-\\bar y)+\\Delta x_i\\Delta y_i/12]",
      sum(s.segments.map((v) => v.ixy)),
      inertia(s.ixy),
    ],
    ["I_p", "I_x+I_y", sum([s.ix, s.iy]), inertia(s.polar)],
    [
      "J_{cx}",
      "I_x+\\sum_i d^3\\Delta y_i^2/(12L_i)",
      sum([s.ix, s.jx - s.ix]),
      inertia(s.jx),
    ],
    [
      "J_{cy}",
      "I_y+\\sum_i d^3\\Delta x_i^2/(12L_i)",
      sum([s.iy, s.jy - s.iy]),
      inertia(s.jy),
    ],
    [
      "J_{cxy}",
      "I_{xy}+\\sum_i d^3\\Delta x_i\\Delta y_i/(12L_i)",
      sum([s.ixy, s.jxy - s.ixy]),
      inertia(s.jxy),
    ],
  ]);
  const transfer: Row[] = [
    [
      "\\gamma_{vx}",
      "1-\\frac{1}{1+\\tfrac23\\sqrt{b_y/b_x}}",
      "1-\\frac{1}{1+\\tfrac23\\sqrt{" + f(s.by) + "/" + f(s.bx) + "}}",
      f(s.gx),
    ],
    [
      "\\gamma_{vy}",
      "1-\\frac{1}{1+\\tfrac23\\sqrt{b_x/b_y}}",
      "1-\\frac{1}{1+\\tfrac23\\sqrt{" + f(s.bx) + "/" + f(s.by) + "}}",
      f(s.gy),
    ],
    [
      "V_u",
      s.overridden ? "V_{override}" : "V_{support}",
      f(s.load.vu),
      dim(s.load.vu, "kip"),
    ],
  ];
  for (const axis of ["x", "y"] as const) {
    const key = axis === "x" ? "mx" : "my",
      offset = axis === "x" ? s.y : s.x;
    transfer.push([
      "M_{" + axis + ",c}",
      s.overridden
        ? "M_{override}"
        : "M_" + axis + "-V_u\\bar " + (axis === "x" ? "y" : "x") + "/12",
      s.overridden
        ? f(s.load[key])
        : f(m[key]) + "-" + div(times(m.vu, offset), "12"),
      dim(s.load[key], "kip\\,ft"),
    ]);
  }
  transfer.push(
    [
      "T_x",
      "12000\\,\\gamma_{vx} M_{x,c}",
      times(12000, s.gx, s.load.mx),
      dim(s.tx, "lb\\,in"),
    ],
    [
      "T_y",
      "12000\\,\\gamma_{vy} M_{y,c}",
      times(12000, s.gy, s.load.my),
      dim(s.ty, "lb\\,in"),
    ],
    [
      "D_J",
      "J_{cx}J_{cy}-J_{cxy}^2",
      times(s.jx, s.jy) + "-(" + f(s.jxy) + ")^2",
      dim(s.det, "in^8"),
    ],
    [
      "k_x",
      "\\frac{T_yJ_{cx}-T_xJ_{cxy}}{D_J}",
      div(times(s.ty, s.jx) + "-" + times(s.tx, s.jxy), f(s.det)),
      dim(s.slopeX, "psi/in"),
    ],
    [
      "k_y",
      "\\frac{T_xJ_{cy}-T_yJ_{cxy}}{D_J}",
      div(times(s.tx, s.jy) + "-" + times(s.ty, s.jxy), f(s.det)),
      dim(s.slopeY, "psi/in"),
    ],
    [
      "v_{dir}",
      "1000V_u/A_c",
      div(times(1000, s.load.vu), f(s.area)),
      psi(s.direct),
    ],
    [
      "v_{peak}",
      "v_{dir}+k_x(x_p-\\bar x)+k_y(y_p-\\bar y)",
      sum([s.direct, s.slopeX * x, s.slopeY * y]),
      psi(s.peak.v),
    ],
  );
  group("Moment transfer and peak stress", "§8.4.4.2 · coupled axes", transfer);
  const strength: Row[] = [
    [
      "\\beta",
      "\\max(c_x,c_y)/\\min(c_x,c_y)",
      div(f(Math.max(width, height)), f(Math.min(width, height))),
      f(s.beta),
    ],
    [
      "\\alpha_s",
      "\\{40,30,20\\}",
      "\\text{" + (m.shape === "Wall end" ? "Edge analogy" : m.position) + "}",
      f(s.alpha),
    ],
    [
      "\\lambda_{s,0}",
      "\\min(1,\\sqrt{2/(1+d/10)})",
      "\\min(1,\\sqrt{2/(1+" + f(s.d) + "/10)})",
      f(size),
    ],
    [
      "\\lambda_s",
      s.lambda > size ? "1\\;\\text{per §22.6.6.2}" : "\\lambda_{s,0}",
      f(s.lambda),
      f(s.lambda),
    ],
    [
      "R_c",
      "\\min(100,\\sqrt{f_c^\\prime})",
      "\\min(100,\\sqrt{" + f(m.fc) + "})",
      f(root),
    ],
    [
      "v_c",
      limited
        ? "2\\lambda_s R_c"
        : "\\lambda_s R_c" +
          min([String(a), "2+4/\\beta", "2+\\alpha_s d/b_0"]),
      limited
        ? times(2, s.lambda, root)
        : times(s.lambda, root) +
          "\\cdot " +
          min([String(a), f(2 + 4 / s.beta), f(2 + (s.alpha * s.d) / s.b)]),
      psi(s.vc),
    ],
  ];
  if (inner) {
    strength.push(
      [
        "A_v",
        "n_{eff}\\pi d_b^2/4",
        f(lines) + "\\pi(" + f(m.diameter) + ")^2/4",
        dim(r.av, "in^2"),
      ],
      [
        "f_{yt,eff}",
        "\\min(f_{yt},60000)",
        "\\min(" + f(m.fy) + ",60000)",
        psi(fy),
      ],
      [
        "v_s",
        "\\frac{A_v f_{yt,eff}}{b_0 s}",
        div(times(r.av, fy), times(s.b, m.spacing)),
        psi(s.vs),
      ],
      [
        "v_{lim}",
        (studs ? "8" : "6") + "\\phi\\sqrt{f_c^\\prime}",
        times(studs ? 8 : 6, 0.75) + "\\sqrt{" + f(m.fc) + "}",
        psi(s.cap!),
      ],
    );
  }
  strength.push(
    [
      "\\phi v_n",
      inner ? "\\min[\\phi(v_c+v_s),v_{lim}]" : "\\phi v_c",
      inner
        ? min(["0.75(" + f(s.vc) + "+" + f(s.vs) + ")", f(s.cap!)])
        : times(0.75, s.vc),
      psi(s.capacity),
    ],
    [
      "\\mathrm{DCR}",
      "\\frac{\\max |v_u|}{\\phi v_n}",
      div(f(s.demand), f(s.capacity)),
      f(s.dcr),
    ],
  );
  group("Resistance and utilization", "§§21.2, 22.6.5–8", strength);
  return data;
}

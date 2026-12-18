import { jsPDF } from "jspdf";
import type { Model } from "./model";
import { units } from "./model";
import { dimensions } from "./geometry";
import { type Result, type Section } from "./engine";
import { ink as stressInk, stations, stressRange, signed } from "./stress";
export function report(m: Model, r: Result) {
  const pdf = new jsPDF({ unit: "pt", format: "letter", compress: true });
  const ink = "#14283c",
    teal = "#087a71",
    gray = "#52667b",
    pale = "#edf4f6",
    red = "#ad3741";
  const u = units(m),
    { w, h, wall, round } = dimensions(m);
  const safe = (a: string) =>
    a
      .replaceAll("−", "-")
      .replaceAll("·", "-")
      .replaceAll("²", "^2")
      .replaceAll("⁴", "^4")
      .replace(/[^\x20-\x7E]/g, "?");
  const fmt = (n: number, q: Parameters<typeof u.fmt>[1]) => safe(u.fmt(n, q));
  const len = (v: number) => fmt(v, "len"),
    stress = (v: number) => fmt(v, "stress");
  function text(
    a: string,
    x: number,
    y: number,
    size = 10,
    bold = false,
    c = ink,
    right = false,
  ) {
    pdf
      .setFont("helvetica", bold ? "bold" : "normal")
      .setFontSize(size)
      .setTextColor(c);
    pdf.text(safe(a), x, y, { align: right ? "right" : "left" });
  }
  function rect(x: number, y: number, width: number, height: number, c = pale) {
    pdf.setFillColor(c).rect(x, y, width, height, "F");
  }
  function heading(a: string, no: number) {
    if (no > 1) pdf.addPage();
    rect(0, 0, 612, 5, teal);
    text("PUNCH   /   TWO-WAY SHEAR", 36, 37, 10, true, teal);
    text(
      "ACI 318-" +
        m.edition +
        "     /     " +
        m.units +
        "     /     " +
        new Date().toISOString().slice(0, 10),
      576,
      37,
      9,
      false,
      gray,
      true,
    );
    text(a, 36, 70, 21, true);
    text(m.name || "Untitled calculation", 36, 89, 11, false, gray);
    rect(36, 748, 540, 1);
    text(
      "Preliminary check   /   Independent engineering review required",
      36,
      766,
      9,
      false,
      gray,
    );
    text(
      no + " / " + (r.sections.length + 1 + (r.holes.length ? 1 : 0)),
      576,
      766,
      9,
      true,
      teal,
      true,
    );
  }
  function rows(x: number, y: number, title: string, data: string[][]) {
    rect(x, y, 262, 23);
    text(title, x + 8, y + 15, 10, true, teal);
    data.forEach(([a, b], i) => {
      const py = y + 40 + i * 19;
      text(a, x + 7, py, 9, false, gray);
      text(b, x + 255, py, b.length > 26 ? 8 : 9, true, ink, true);
      rect(x, py + 5, 262, 0.55);
    });
  }
  const c = r.critical;
  heading("Punching shear review", 1);
  rect(36, 105, 540, 60, ink);
  text("GOVERNING DCR", 49, 126, 9, true, "#9ae2cf");
  text(c.dcr.toFixed(4) + "   /   " + c.name, 49, 151, 17, true, "#ffffff");
  text(
    c.dcr > 1
      ? "OVER LIMIT"
      : r.warnings.length || r.notes.length
        ? "REVIEW"
        : "WITHIN STRESS LIMIT",
    562,
    141,
    11,
    true,
    "#ffffff",
    true,
  );
  rows(36, 180, "Support and slab", [
    [
      wall ? "Engaged X / thickness" : "Support",
      m.shape + " / " + (wall ? "U cut" : m.position),
    ],
    [round ? "Diameter" : "X by Y", round ? len(w) : len(w) + " x " + len(h)],
    ["Slab h / average d", len(m.h) + " / " + len(m.d)],
    ["Concrete strength", stress(m.fc)],
    ["Drop X by Y", m.drop ? len(m.dx) + " x " + len(m.dy) : "None"],
    ["Added thickness", m.drop ? len(m.extra) : "-"],
    ["Vu at support", fmt(m.vu, "force")],
    ["Mx / My", fmt(m.mx, "moment") + " / " + fmt(m.my, "moment")],
  ]);
  rows(314, 180, "Reinforcement", [
    ["Type", m.kind],
    ...(!r.rails.length
      ? []
      : [
          ["Credited lines / rows", r.credited + " / " + m.rows],
          [
            round ? "Lines per quadrant" : "Lines along X / Y",
            round ? String(m.nx) : m.nx + " / " + m.ny,
          ],
          [
            "Diameter / inset",
            len(m.diameter) + " / " + (round ? "-" : len(m.inset)),
          ],
          ["First / spacing", len(m.first) + " / " + len(m.spacing)],
          [
            "Yield / used",
            stress(m.fy) + " / " + stress(Math.min(m.fy, 60000)),
          ],
          ["Area per line Av", fmt(r.av, "area")],
          ["22.6.6.2 confirmed", m.qualified ? "Yes" : "No"],
        ]),
  ]);
  rect(36, 383, 540, 24);
  const cols = [44, 249, 342, 433, 503, 568];
  ["Critical section", "b0", "Peak |vu|", "phi vn", "DCR", "Loads"].forEach(
    (v, i) => text(v, cols[i], 399, 9, true, teal, i > 0),
  );
  r.sections.forEach((a, i) =>
    [
      a.name,
      len(a.b),
      stress(a.demand),
      stress(a.capacity),
      a.dcr.toFixed(4),
      a.overridden ? "Manual" : "Shifted",
    ].forEach((v, j) =>
      text(
        v,
        cols[j],
        424 + i * 20,
        9,
        j === 4,
        j === 4 && a.dcr > 1 ? red : ink,
        j > 0,
      ),
    ),
  );
  let y = 488;
  text("Basis and review items", 36, y, 12, true);
  y += 18;
  const notes = [
    ...r.warnings,
    ...r.notes,
    "Normalweight, nonprestressed slab. US equations with converted SI display. ACI 318-" +
      m.edition +
      " sections 8.4, 8.7, 21.2 and 22.6. Strength factor phi = 0.75. Verify all dimensions, material limits and detailing.",
    "Positive Mx increases stress at +Y and positive My at +X. Shifted moments subtract Vu times the respective centroid offset. Loads are net factored actions. No distributed load is deducted automatically.",
    "Support and drop sections are d/2 beyond their faces. The outer steel polygon offsets the hull of the final legs by d/2. Verify the shortest valid perimeter, edge cuts and actual reinforcement layout.",
    "Excluded checks include opening trim, flexural transfer strength, anchorage, one-way shear and seismic requirements. A stress ratio alone does not establish adequacy.",
  ];
  for (const [i, n] of notes.entries()) {
    pdf.setFont("helvetica", "normal").setFontSize(8.5);
    const lines = pdf.splitTextToSize(safe(n), 530) as string[];
    for (const line of lines) {
      text(line, 36, y, 8.5, false, i < r.warnings.length ? red : gray);
      y += 10;
    }
    y += 2;
  }
  function section(a: Section, i: number) {
    heading("0" + (i + 1) + "    " + a.name, i + 2);
    const coord = (x: number, y: number) => u.num(x, "len") + ", " + len(y);
    rows(36, 108, "Section properties", [
      ["Effective depth d", len(a.d)],
      ["Perimeter b0", len(a.b)],
      ["Shear area b0 d", fmt(a.area, "area")],
      ["Centroid X , Y", coord(a.x, a.y)],
      ["Extent X , Y", coord(a.bx, a.by)],
      ...["ix", "iy", "ixy", "polar", "jx", "jy", "jxy"].map((k, j) => [
        ["Ix", "Iy", "Ixy", "Polar Ix + Iy", "Jcx", "Jcy", "Jcxy"][j],
        fmt(a[k as "ix"], "inertia"),
      ]),
    ]);
    rows(
      314,
      108,
      "Stress check   /   " +
        (a.overridden ? "manual centroid loads" : "transferred loads"),
      [
        ["Vu", fmt(a.load.vu, "force")],
        [
          "Mx / My",
          fmt(a.load.mx, "moment") + " / " + fmt(a.load.my, "moment"),
        ],
        ["Gamma vx / vy", a.gx.toFixed(4) + " / " + a.gy.toFixed(4)],
        ["Direct stress", stress(a.direct)],
        [
          "Signed range",
          signed(m, a.min.v, true) + " to " + signed(m, a.max.v, true),
        ],
        ["Critical X , Y", coord(a.peak.x, a.peak.y)],
        [
          "Alpha / beta / size",
          [a.alpha, a.beta, a.lambda].map((v) => u.num(v)).join(" / "),
        ],
        ["vc / vs", stress(a.vc) + " / " + stress(a.vs)],
        ["Upper limit", a.cap ? stress(a.cap) : "-"],
        ["Design phi vn", stress(a.capacity)],
        ["Absolute demand", stress(a.demand)],
        ["DCR", a.dcr.toFixed(5)],
      ],
    );
    text("Plan   /   +Y up, +X right", 36, 389, 10, true, teal);
    text("Signed stress along perimeter", 314, 389, 10, true, teal);
    const extent = [...a.path, ...r.holes.flatMap((h) => h.boundary)];
    const cx =
      (Math.max(...extent.map((p) => p.x)) +
        Math.min(...extent.map((p) => p.x))) /
      2;
    const cy =
      (Math.max(...extent.map((p) => p.y)) +
        Math.min(...extent.map((p) => p.y))) /
      2;
    const k = Math.min(
        148 /
          (Math.max(...extent.map((p) => p.y)) -
            Math.min(...extent.map((p) => p.y))),
        218 /
          (Math.max(...extent.map((p) => p.x)) -
            Math.min(...extent.map((p) => p.x))),
      ),
      px = (x: number) => 160 + k * (x - cx),
      py = (y: number) => 483 - k * (y - cy);
    if (round) pdf.setFillColor(pale).circle(px(0), py(0), (k * w) / 2, "F");
    else rect(px(-w / 2), py(h / 2), w * k, h * k);
    const amber = "#945d09";
    for (const h of r.holes) {
      const o = h.o;
      pdf.setDrawColor(amber).setFillColor("#ffe4b5").setLineWidth(0.85);
      if (o.shape === "Circle")
        pdf.circle(px(o.x), py(o.y), (k * o.width) / 2, "FD");
      else
        pdf.rect(
          px(o.x - o.width / 2),
          py(o.y + o.height / 2),
          k * o.width,
          k * o.height,
          "FD",
        );
    }
    pdf.setLineDashPattern([2, 2], 0);
    for (const g of a.gaps) {
      rect(
        314 + (261 * g.a.s) / a.gross,
        409,
        (261 * (g.b.s - g.a.s)) / a.gross,
        136,
        "#ffebc9",
      );
      pdf
        .setDrawColor(amber)
        .setLineWidth(1)
        .line(px(g.a.x), py(g.a.y), px(g.b.x), py(g.b.y));
    }
    for (const o of a.masks)
      for (const angle of [o.start, o.end]) {
        // Reach the tangent point and the cut on the perimeter, whichever is farther.
        const dx = Math.cos(angle),
          dy = Math.sin(angle);
        const onRay = (p: { x: number; y: number }) =>
          Math.abs(p.x * dy - p.y * dx) < 1e-7 ? p.x * dx + p.y * dy : 0;
        const touch =
          o.o.shape === "Circle"
            ? Math.sqrt(o.radius ** 2 - (o.o.width / 2) ** 2)
            : Math.max(...o.boundary.map(onRay));
        const length = Math.max(
          touch,
          ...a.gaps.flatMap((g) => [onRay(g.a), onRay(g.b)]),
        );
        pdf
          .setDrawColor(amber)
          .setLineWidth(0.6)
          .line(
            px(0),
            py(0),
            px(length * Math.cos(angle)),
            py(length * Math.sin(angle)),
          );
      }
    pdf.setLineDashPattern([], 0);
    const range = stressRange(a);
    const sy = (v: number) => 539 - 122 * range(v);
    for (const v of [a.min.v, a.max.v]) rect(314, sy(v), 261, 1);
    rect(314, sy(0), 261, 0.8, gray);
    text("0", 310, sy(0) + 3, 8, true, gray, true);
    for (const q of stations(a, 22)) {
      const x = 314 + (261 * q.s) / a.gross,
        y = sy(q.v),
        height = sy(0) - y;
      if (Math.abs(height) < 0.1) continue;
      const h = Math.sign(height) * Math.min(5, Math.abs(height) * 0.5);
      pdf
        .setDrawColor(stressInk(q.v))
        .setLineWidth(0.8)
        .line(x, sy(0), x, y + h * 0.5);
      pdf
        .setFillColor(stressInk(q.v))
        .triangle(x, y, x - h * 0.45, y + h, x + h * 0.45, y + h, "F");
    }
    const trace = stations(a, 120);
    for (let j = 1; j < trace.length; j++) {
      const p = trace[j - 1],
        q = trace[j];
      if (p.run !== q.run) continue;
      pdf
        .setDrawColor(stressInk(p.v + q.v))
        .setLineWidth(2.8)
        .setLineCap("round")
        .line(px(p.x), py(p.y), px(q.x), py(q.y));
      pdf
        .setLineWidth(2)
        .line(
          314 + (261 * p.s) / a.gross,
          sy(p.v),
          314 + (261 * q.s) / a.gross,
          sy(q.v),
        );
    }
    pdf.setFillColor(ink).circle(px(a.peak.x), py(a.peak.y), 3, "F");
    pdf
      .setDrawColor(ink)
      .setLineWidth(0.9)
      .line(px(a.x) - 4, py(a.y), px(a.x) + 4, py(a.y))
      .line(px(a.x), py(a.y) - 4, px(a.x), py(a.y) + 4);
    text(
      "Dot = peak    /    Cross = centroid    /    Blue = negative",
      36,
      575,
      9,
      false,
      gray,
    );
    text("0", 314, 559, 9);
    text(len(a.gross), 575, 559, 9, false, ink, true);
    text(
      "Min " +
        signed(m, a.min.v, true) +
        "     /     Max " +
        signed(m, a.max.v, true),
      314,
      575,
      9,
      false,
      gray,
    );
    rect(36, 593, 540, 1);
    text("Calculation method", 36, 617, 11, true);
    const lines = [
      "v = Vu / (b0 d) + kx (x - xc) + ky (y - yc). DCR = max |v| / design strength.",
      "[Jcy, Jcxy; Jcxy, Jcx] [kx, ky] = [gamma vy My, gamma vx Mx] in consistent units.",
      "Jc includes projected length times depth-cubed strip terms. Polar inertia is the sum of plan second moments.",
      "Concrete only: vc = size factor x sqrt(fc) x min(4, 2 + 4/beta, 2 + alpha d/b0) in psi.",
      "Stud zone uses 3 instead of 4. Stirrups and the outer steel check use 2 times size factor times sqrt(fc).",
      "vs = Av fyt / (b0 s) inside. Design strength = 0.75 (vc + vs), subject to the applicable upper limit.",
      "See review items on page 1. Distance begins at X , Y = " +
        coord(a.path[0].x, a.path[0].y) +
        ", counterclockwise.",
    ];
    lines.forEach((l, j) => text(l, 36, 636 + j * 15, 9, false, gray));
  }
  r.sections.forEach(section);
  if (r.holes.length) {
    heading("Opening deductions", r.sections.length + 2);
    text(
      "ACI 318-" +
        m.edition +
        "    /    22.6.4.3    /    Coordinates and lengths in " +
        u.label.len,
      36,
      113,
      10,
      true,
      teal,
    );
    text(
      "Angles in degrees from +X. Tangent sectors are combined before subtracting excluded lengths.",
      36,
      131,
      9,
      false,
      gray,
    );
    rect(36, 145, 540, 21);
    const x = [43, 109, 216, 322, 402, 510];
    const tableLine = (fields: string[], y: number, bold = false) =>
      fields.forEach((str, i) =>
        text(str, x[i], y, 8.5, bold, bold ? teal : ink),
      );
    tableLine(
      ["ID", "Center X, Y", "Dia. or X by Y", "Clearance", "Angles", "Zone"],
      159,
      true,
    );
    const num = (v: number) => u.num(v, "len", 2);
    r.holes.forEach((o, i) => {
      const shape = o.o;
      tableLine(
        [
          "O" + o.index + " " + (shape.shape === "Circle" ? "circle" : "rect"),
          num(shape.x) + ", " + num(shape.y),
          num(shape.width) +
            (shape.shape === "Circle" ? "" : " x " + num(shape.height)),
          num(o.gap),
          [o.start, o.end]
            .map((t) => ((t * 180) / Math.PI).toFixed(2))
            .join(" to "),
          o.near ? "Support" : o.dropNear ? "Drop only" : "Remote",
        ],
        180 + 16 * i,
      );
    });
    const top = 192 + 16 * r.holes.length;
    rect(36, top, 540, 22);
    ["Section", "Gross", "Excluded", "Effective", "DCR"].forEach((a, i) =>
      text(a, [43, 216, 322, 402, 510][i], top + 15, 9, true, teal),
    );
    r.sections.forEach((s, i) =>
      tableLine(
        [
          s.name,
          "",
          num(s.gross),
          num(s.gross - s.b),
          num(s.b),
          s.dcr.toFixed(4),
        ],
        top + 38 + 17 * i,
      ),
    );
    text(
      "Support limit 4h = " +
        len(r.holes[0].limit) +
        (m.drop
          ? ". Drop check also includes openings within " +
            len(4 * m.h) +
            " of its footprint."
          : "."),
      36,
      top + 96,
      9,
      false,
      gray,
    );
    text(
      "Amber marks openings and ineffective intervals. Plot distances follow the gross perimeter.",
      36,
      top + 111,
      9,
      false,
      gray,
    );
    text(
      "Steel lines removed for interference = " +
        r.removed.length +
        ". Credited lines = " +
        r.credited +
        ". Check trim, remaining layout and load transfer.",
      36,
      top + 126,
      9,
      false,
      gray,
    );
  }
  return pdf;
}

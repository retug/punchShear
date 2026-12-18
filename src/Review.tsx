import { useState } from "react";
import { Sigma, ChevronDown } from "lucide-react";
import katex from "katex";
import "katex/dist/katex.min.css";
import { type Model, type Id, units } from "./model";
import type { Section, Result } from "./engine";
import { steps } from "./equations";
import { degrees } from "./openings";
import { signed } from "./stress";

export function Review({
  m,
  r,
  s,
  select,
}: {
  m: Model;
  r: Result;
  s: Section;
  select: (id: Id) => void;
}) {
  const [sub, setSub] = useState(true);
  const u = units(m),
    l = (n: number) => u.num(n, "len", 3);
  const xy = (p: { x: number; y: number }) => l(p.x) + ", " + l(p.y);
  const math = (formula: string) => (
    <span
      className="math"
      dangerouslySetInnerHTML={{
        __html: katex.renderToString(formula, {
          displayMode: true,
          throwOnError: false,
          trust: false,
        }),
      }}
    />
  );
  return (
    <section className="card reviewSteps" id="calculations">
      <div className="between reviewHead">
        <h2>
          <Sigma />
          Calculation steps
        </h2>
        <div className="seg">
          {[false, true].map((v) => (
            <button
              key={String(v)}
              className={sub === v ? "active" : ""}
              onClick={() => setSub(v)}
            >
              {v ? "With substitution" : "Equations"}
            </button>
          ))}
        </div>
      </div>
      <div className="reviewTabs">
        {r.sections.map((a) => (
          <button
            key={a.id}
            className={a.id === s.id ? "chosen" : ""}
            onClick={() => select(a.id)}
          >
            {a.name}
            <b>{a.dcr.toFixed(3)}</b>
          </button>
        ))}
      </div>
      <p>
        ACI 318-{m.edition} · {s.name} ·{" "}
        {s.overridden
          ? "Manual centroid loads"
          : "Loads transferred from support"}{" "}
        · Equations use in, kip, kip·ft and psi.{" "}
        {m.units === "SI" ? "Tables show metric conversions. " : ""}Display
        values are rounded after evaluation.
      </p>
      {r.holes.length > 0 && (
        <>
          <div className="cutsSummary">
            <div>
              Gross perimeter<b>{u.fmt(s.gross, "len")}</b>
            </div>
            <div>
              Excluded once<b>{u.fmt(s.gross - s.b, "len")}</b>
            </div>
            <div>
              Effective b₀<b>{u.fmt(s.b, "len")}</b>
            </div>
            <div>
              Centroid ({u.label.len})<b>{xy(s)}</b>
            </div>
          </div>
          <div className="tableWrap">
            <table>
              <thead>
                <tr>
                  <th>Opening</th>
                  <th>Center ({u.label.len})</th>
                  <th>Support clearance</th>
                  <th>4h at support</th>
                  {s.id === "drop" && (
                    <>
                      <th>Drop clearance</th>
                      <th>4h at drop</th>
                    </>
                  )}
                  <th>Tangent angles</th>
                  <th>Projection</th>
                </tr>
              </thead>
              <tbody>
                {r.holes.map((h) => (
                  <tr key={h.index}>
                    <td>
                      O{h.index} · {h.o.shape}
                    </td>
                    <td>{xy(h.o)}</td>
                    <td>{u.fmt(h.gap, "len")}</td>
                    <td>{u.fmt(h.limit, "len")}</td>
                    {s.id === "drop" && (
                      <>
                        <td>{u.fmt(h.dropGap, "len")}</td>
                        <td>{u.fmt(4 * m.h, "len")}</td>
                      </>
                    )}
                    <td>
                      {(h.start * degrees).toFixed(2)}° to{" "}
                      {(h.end * degrees).toFixed(2)}°
                    </td>
                    <td>{s.masks.includes(h) ? "Applied" : "Outside limit"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p>
            Amber rays bound the excluded sectors. Overlaps count once. The
            gross section dimensions determine γᵥ.{" "}
            {m.drop &&
              "The support screen uses the thickened slab. The drop section also includes openings closer than 4h to the drop footprint using slab h. "}
            Actual cuts through more distant perimeters also reduce length.{" "}
            {m.kind !== "None" &&
              "Credited lines = " +
                r.credited +
                ". Removed for interference = " +
                r.removed.length +
                "."}
          </p>
        </>
      )}
      {steps(m, r, s).map((group, i) => (
        <details open key={group.title} className="calcGroup">
          <summary>
            <span className="index">0{i + 1}</span>
            {group.title}
            <small>{group.ref}</small>
            <ChevronDown className="arrow" />
          </summary>
          {group.rows.map(([name, expression, values, answer]) => (
            <div className="mathRow" key={name}>
              {math(name + "=" + expression)}
              {sub && math("=" + values)}
              <div className="mathResult">{math("=" + answer)}</div>
            </div>
          ))}
          {i === 0 && s.gaps.length > 0 && (
            <details className="calcTable">
              <summary>
                Excluded segments · {s.gaps.length}
                <ChevronDown className="arrow" />
              </summary>
              <p>
                Coordinates and distances in {u.label.len}. Stations follow the
                gross perimeter from ({xy(s.path[0])}) counterclockwise.
              </p>
              <div className="tableWrap">
                <table>
                  <thead>
                    <tr>
                      {[
                        "Segment",
                        "Start (x, y)",
                        "End (x, y)",
                        "Start station",
                        "End station",
                        "Excluded length",
                      ].map((a) => (
                        <th key={a}>{a}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {s.gaps.map(({ a, b }, j) => (
                      <tr key={j}>
                        <td>{j + 1}</td>
                        <td>{xy(a)}</td>
                        <td>{xy(b)}</td>
                        <td>{l(a.s)}</td>
                        <td>{l(b.s)}</td>
                        <td>{l(b.s - a.s)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </details>
          )}
          {i === 1 && (
            <details className="calcTable" open={r.holes.length > 0}>
              <summary>
                Effective segments · {s.segments.length}
                <ChevronDown className="arrow" />
              </summary>
              <p>
                Endpoints and lengths in {u.label.len}. Contributions about the
                section centroid in {u.label.inertia}.
              </p>
              <div className="tableWrap">
                <table>
                  <thead>
                    <tr>
                      {[
                        "Segment",
                        "Start (x, y)",
                        "End (x, y)",
                        "Length",
                        "Iₓ",
                        "Iᵧ",
                        "Iₓᵧ",
                      ].map((a) => (
                        <th key={a}>{a}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {s.segments.map((seg, j) => (
                      <tr key={j}>
                        <td>{j + 1}</td>
                        <td>{xy(seg.p)}</td>
                        <td>{xy(seg.q)}</td>
                        <td>{l(seg.l)}</td>
                        {[seg.ix, seg.iy, seg.ixy].map((v, k) => (
                          <td key={k}>{u.num(v, "inertia", 3)}</td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </details>
          )}
          {i === 2 && (
            <details className="calcTable" open={r.holes.length > 0}>
              <summary>
                Point stresses · {u.label.stress}
                <ChevronDown className="arrow" />
              </summary>
              <div className="tableWrap">
                <table>
                  <thead>
                    <tr>
                      {[
                        "Point (" + u.label.len + ")",
                        "Direct",
                        "Mₓ term",
                        "Mᵧ term",
                        "Total vᵤ",
                      ].map((a) => (
                        <th key={a}>{a}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {s.points.map((p) => (
                      <tr key={p.s} className={p === s.peak ? "peakRow" : ""}>
                        <td>{xy(p)}</td>
                        {[s.direct, p.mxTerm, p.myTerm, p.v].map((v, k) => (
                          <td key={k}>{signed(m, v)}</td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </details>
          )}
        </details>
      ))}
    </section>
  );
}

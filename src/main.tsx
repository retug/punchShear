import { Review } from "./Review";
import { useState, useRef, useMemo } from "react";
import { createRoot } from "react-dom/client";
import {
  BookOpen,
  FolderOpen,
  Save,
  FileDown,
  ChevronDown,
  CircleCheck,
  TriangleAlert,
  Info,
  ChevronRight,
  Settings2,
  RotateCcw,
  X,
} from "lucide-react";
import "@fontsource-variable/inter/index.css";
import "./style.css";
import {
  base,
  examples,
  read,
  save,
  type Model,
  type Id,
  units,
} from "./model";
import { analyze, type Section, type Result } from "./engine";
import { signed } from "./stress";
import { Viewer } from "./Viewer";
import { Inputs, Loads } from "./Inputs";

function Results({
  m,
  r,
  s,
  select,
  patch,
}: {
  m: Model;
  r: Result;
  s: Section;
  select: (id: Id) => void;
  patch: (p: Partial<Model>) => void;
}) {
  const u = units(m),
    c = r.critical,
    f = u.fmt;
  const bad = c.dcr > 1,
    review = r.warnings.length || r.notes.length,
    Icon = bad || review ? TriangleAlert : CircleCheck;
  const pair = (a: number, b: number) => u.num(a, "len") + ", " + f(b, "len");
  const rows = (list: (string | number)[][]) => (
    <dl>
      {list.map(([a, b]) => (
        <div key={a}>
          <dt>{a}</dt>
          <dd>{b}</dd>
        </div>
      ))}
    </dl>
  );
  const setLoad = (v?: typeof s.load) =>
    patch({ overrides: { ...m.overrides, [s.id]: v } });
  return (
    <aside className="results">
      <div className={"card summary " + (bad ? "bad" : review ? "review" : "")}>
        <div className="between">
          <h2>Governing DCR</h2>
          <span className="status">
            <Icon />
            {bad ? "Over limit" : review ? "Review" : "Within limit"}
          </span>
        </div>
        <div className="big">
          {c.dcr.toFixed(3)}
          <small> / 1.000</small>
        </div>
        <div className="meter">
          <div style={{ width: Math.min(100, c.dcr * 100) + "%" }} />
        </div>
        <div className="between">
          <b>{c.name}</b>
          <span>
            {u.num(c.demand, "stress")} / {f(c.capacity, "stress")}
          </span>
        </div>
      </div>
      {!!review && (
        <div className="alerts card">
          {[...r.warnings, ...r.notes].map((a) => (
            <div key={a}>
              <TriangleAlert />
              {a}
            </div>
          ))}
        </div>
      )}
      <div className="card sections">
        <div className="between">
          <h2>Critical sections</h2>
          <a href="#calculations" className="jump">
            Steps ↓
          </a>
        </div>
        {r.sections.map((a, i) => (
          <button
            key={a.id}
            className={a === s ? "selected" : ""}
            onClick={() => select(a.id)}
          >
            <span className="index">0{i + 1}</span>
            <span>
              {a.name}
              {a.overridden ? " *" : ""}
              <small>b₀ = {f(a.b, "len")}</small>
            </span>
            <strong className={a.dcr > 1 ? "fail" : ""}>
              {a.dcr.toFixed(3)}
            </strong>
            <ChevronRight />
          </button>
        ))}
      </div>
      <div className="card details" key={s.id}>
        <div className="between">
          <h2>Centroid loads</h2>
          <button
            className="link"
            onClick={() => setLoad(s.overridden ? undefined : s.load)}
          >
            {s.overridden ? "Reset" : "Override"}
          </button>
        </div>
        {s.overridden ? (
          <Loads
            m={m}
            load={s.load}
            change={(v) => setLoad({ ...s.load, ...v })}
          />
        ) : (
          <div className="loadSummary">
            {f(s.load.vu, "force")} · {f(s.load.mx, "moment")} ·{" "}
            {f(s.load.my, "moment")}
          </div>
        )}
        <p>
          {s.overridden
            ? "Fixed at this centroid until reset."
            : "Vᵤ, Mₓ, Mᵧ from support center. No distributed load deducted."}
        </p>
      </div>
      <div className="card details">
        <div className="between">
          <h2>Section properties</h2>
          <span className="index">0{r.sections.indexOf(s) + 1}</span>
        </div>
        {rows([
          ["Effective depth d", f(s.d, "len")],
          ...(r.holes.length
            ? [
                ["Gross perimeter", f(s.gross, "len")],
                ["Excluded length", f(s.gross - s.b, "len")],
              ]
            : []),
          ["Effective b₀", f(s.b, "len")],
          ["Shear area Ac", f(s.area, "area")],
          ["Centroid (x, y)", pair(s.x, s.y)],
          ["Iₓ", f(s.ix, "inertia")],
          ["Iᵧ", f(s.iy, "inertia")],
          ["Iₓᵧ", f(s.ixy, "inertia")],
          ["Polar Iₓ + Iᵧ", f(s.polar, "inertia")],
          ["Jcₓ", f(s.jx, "inertia")],
          ["Jcᵧ", f(s.jy, "inertia")],
          ["Jcₓᵧ", f(s.jxy, "inertia")],
        ])}
      </div>
      <details className="card group calculation" open>
        <summary>
          <Settings2 />
          Demand & capacity
          <ChevronDown className="arrow" />
        </summary>
        {rows([
          ["γᵥₓ / γᵥᵧ", u.num(s.gx) + " / " + u.num(s.gy)],
          ["Direct shear", f(s.direct, "stress")],
          ["Minimum", signed(m, s.min.v, true)],
          ["Maximum", signed(m, s.max.v, true)],
          ["Range Δv", f(s.max.v - s.min.v, "stress")],
          ["Peak (x, y)", pair(s.peak.x, s.peak.y)],
          [
            "αs / β / λs",
            [s.alpha, s.beta, s.lambda].map((x) => u.num(x)).join(" / "),
          ],
          ["Concrete vc", f(s.vc, "stress")],
          ...(s.cap
            ? [
                ["Area Av", f(r.av, "area")],
                ["Steel vs", f(s.vs, "stress")],
                ["Upper limit", f(s.cap, "stress")],
              ]
            : []),
          ["Design φvn", f(s.capacity, "stress")],
          ["DCR", s.dcr.toFixed(4)],
        ])}
      </details>
    </aside>
  );
}
function App() {
  const [m, set] = useState(base),
    [id, select] = useState<Id>("support"),
    [error, setError] = useState(""),
    [revision, refresh] = useState(0);
  const file = useRef<HTMLInputElement>(null),
    dialog = useRef<HTMLDialogElement>(null);
  const outcome = useMemo(() => {
    try {
      return analyze(m);
    } catch (e) {
      return e instanceof Error ? e.message : "Invalid inputs";
    }
  }, [m]);
  const r = typeof outcome === "string" ? null : outcome,
    s = r?.sections.find((a) => a.id === id) ?? r?.sections[0];
  function patch(p: Partial<Model>) {
    set({ ...m, ...p });
    setError("");
  }
  function reset(next: Model) {
    set(next);
    select("support");
    refresh((v) => v + 1);
    dialog.current?.close();
    setError("");
  }
  const filename = m.name.replace(/[^a-z0-9-]+/gi, "-") || "Punch";
  function download() {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(
      new Blob([save(m)], { type: "application/json" }),
    );
    a.download = filename + ".punch.json";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  }
  return (
    <>
      <header>
        <div className="brand">
          <svg viewBox="0 0 40 40" width="38" height="38" fill="none">
            <rect width="40" height="40" rx="10" fill="#087d74" />
            <path d="M6 17 20 9 34 17 20 25Z" fill="white" />
            <path
              d="m7 23 13 7 13-7"
              stroke="#89eee1"
              strokeWidth="2.6"
              strokeLinejoin="round"
            />
            <path d="m15 17 5-3 5 3-5 3Z" fill="#087d74" />
          </svg>
          Punch<span>Two-way shear</span>
        </div>
        <nav>
          <button
            onClick={() => dialog.current?.showModal()}
            title="Examples and methods"
          >
            <BookOpen />
            Examples
          </button>
          <button onClick={() => file.current?.click()} title="Import JSON">
            <FolderOpen />
            Import
          </button>
          <input
            type="file"
            ref={file}
            hidden
            accept=".json"
            onChange={async (e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              if (!f) return;
              try {
                if (f.size > 100000) throw Error();
                const m = read(await f.text());
                analyze(m);
                reset(m);
              } catch {
                setError(
                  "Cannot import this file. Choose a valid Punch v1 JSON calculation. Your inputs are unchanged.",
                );
              }
            }}
          />
          <button disabled={!r} onClick={download} title="Save inputs">
            <Save />
            Save
          </button>
          <button
            className="primary"
            title="Export PDF"
            disabled={!r}
            onClick={async () => {
              if (r)
                try {
                  const { report } = await import("./report");
                  report(m, r).save(filename + ".pdf");
                } catch {
                  setError(
                    "Report generation failed. Please save your inputs and retry.",
                  );
                }
            }}
          >
            <FileDown />
            Export PDF
          </button>
        </nav>
      </header>
      <div className="workspace">
        <div className="title">
          <div>
            <h1>Punching shear</h1>
            <input
              aria-label="Calculation name"
              maxLength={60}
              value={m.name}
              placeholder="Calculation name"
              onChange={(e) => patch({ name: e.target.value })}
            />
          </div>
          <div className="config">
            <select
              aria-label="ACI edition"
              value={m.edition}
              onChange={(e) =>
                patch({ edition: e.target.value as Model["edition"] })
              }
            >
              <option value="19">ACI 318-19</option>
              <option value="25">ACI 318-25</option>
            </select>
            <div className="seg">
              {(["US", "SI"] as const).map((a) => (
                <button
                  key={a}
                  className={m.units === a ? "active" : ""}
                  onClick={() => patch({ units: a })}
                >
                  {a}
                </button>
              ))}
            </div>
            <button
              title="Reset to default"
              onClick={() =>
                reset({ ...base, units: m.units, edition: m.edition })
              }
            >
              <RotateCcw />
            </button>
          </div>
        </div>
        {error && (
          <div className="alerts card">
            {error}
            <button onClick={() => setError("")}>
              <X />
            </button>
          </div>
        )}
        <div className="layout">
          <Inputs key={revision} {...{ m, patch, r }} />
          {r && s ? (
            <>
              <Viewer {...{ m, r, s }} />
              <Results {...{ m, r, s, patch, select }} />
            </>
          ) : (
            <div className="card invalid">
              <TriangleAlert />
              <h2>Check inputs</h2>
              {String(outcome)}
            </div>
          )}
        </div>
        {r && s && <Review {...{ m, r, s, select }} />}
        <footer>
          <Info /> Preliminary strength check · Normalweight, nonprestressed
          slabs · Verify geometry, detailing and loads before design use.
        </footer>
      </div>
      <dialog ref={dialog}>
        <div className="between">
          <h2>Worked examples</h2>
          <button onClick={() => dialog.current?.close()} title="Close">
            <X />
          </button>
        </div>
        <p>
          Load a case to replace current inputs. Save any changes first.
          Examples open in your display units.
        </p>
        {Object.entries(examples).map(([label, item]) => (
          <button
            className="example"
            key={label}
            onClick={() => reset({ ...item, units: m.units })}
          >
            {label}
            <span>
              ACI 318-{item.edition}
              <ChevronRight />
            </span>
          </button>
        ))}
        <details className="bench">
          <summary>
            Compare with published values <ChevronDown className="arrow" />
          </summary>
          <table>
            <thead>
              <tr>
                <th>Case and quantity</th>
                <th>Reference</th>
                <th>Punch</th>
              </tr>
            </thead>
            <tbody>
              {checks.map(([name, item, i, key, expected]) => (
                <tr key={name}>
                  <td>{name}</td>
                  <td>{expected}</td>
                  <td>
                    {analyze({
                      ...examples[item],
                      edition: m.edition,
                    }).sections[i][key].toFixed(2)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <p>
            US values for ACI 318-{m.edition}. The opening example compares
            support demand with the supplied calcs.app screenshot. Its
            reinforcement is illustrative. The JORDAHL layout uses a 0.625 in
            end inset inferred from the published polygon. The Peikko outer
            section uses assumed rail coordinates. Its perimeter and stress
            remain unverified.
          </p>
        </details>
        <h2>Calculation basis</h2>
        <p>
          ACI 318-19 / 25 §§8.4, 21.2, 22.6. Both editions use the same
          equations in the supported scope. SI converts the US equations. Demand
          uses the largest absolute stress, with φ = 0.75. Arrows start at zero
          and scale linearly to the selected section peak or the largest
          absolute stress across all sections. Positive points up in 3D and
          outward in plan. Negative points down in 3D and inward in plan. Turn
          arrows off to view the physical shear depths with local color scales.
        </p>
        <p>
          Sections follow d/2 offsets. The outside polygon uses the convex hull
          of the last legs, offset along its edge normals. Confirm the actual
          layout and shortest valid perimeter. The Peikko example differs from
          the published outside length and retains the size reduction.
        </p>
        <p>
          Reference cases include{" "}
          <a
            href="https://structurepoint.org/publication/pdf/The%20Role%20of%20GammaF%20in%20Two-way%20Slab%20Punching%20Shear%20Calculations%20in%20ACI%20318.pdf"
            target="_blank"
            rel="noreferrer"
          >
            StructurePoint’s γf study
          </a>{" "}
          (ACI 318-14), MNL-17(21) Ch. 6, JORDAHL 2023 and Peikko DSA 2016. See
          README for benchmark differences. Opening trim, anchorage, flexural
          transfer strength and seismic checks are excluded.
        </p>
      </dialog>
    </>
  );
}
const checks = [
  ["Opening · b₀ in", "Circular opening · 6 in", 0, "b", 117],
  ["Opening · peak psi", "Circular opening · 6 in", 0, "demand", 52.6],
  [
    "StructurePoint interior · psi",
    "Interior · StructurePoint",
    0,
    "demand",
    166.7,
  ],
  ["StructurePoint edge · psi", "Edge · StructurePoint", 0, "demand", 211.9],
  ["MNL-17 peak · psi", "Interior · ACI Handbook 1", 0, "demand", 121],
  ["JORDAHL stud vs · psi", "Interior · JORDAHL", 0, "vs", 231.4],
  ["JORDAHL outer b₀ · in", "Interior · JORDAHL", 1, "b", 284.3],
  ["JORDAHL outer peak · psi", "Interior · JORDAHL", 1, "demand", 89],
  ["Peikko stud vs · psi", "Interior · Peikko DSA", 0, "vs", 356],
  ["Peikko outer b₀ · in", "Interior · Peikko DSA", 1, "b", 491],
  ["Peikko outer peak · psi", "Interior · Peikko DSA", 1, "demand", 102.4],
] as const;
createRoot(document.getElementById("root")!).render(<App />);

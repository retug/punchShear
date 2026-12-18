import { degrees, polar } from "./openings";
import { dimensions } from "./geometry";
import type { Opening } from "./model";
import type { Result } from "./engine";
import { CircleDashed, Trash2, Plus } from "lucide-react";
import { useState, type ReactNode } from "react";
import {
  ArrowDownToLine,
  Box,
  Layers3,
  Grip,
  ChevronDown,
  Square,
  RectangleHorizontal,
  Circle,
  PanelLeftClose,
} from "lucide-react";
import {
  presets,
  units,
  loadFields,
  type Model,
  type Qty,
  type Load,
} from "./model";
type Props = { m: Model; patch: (p: Partial<Model>) => void };
type Numbers = {
  [K in keyof Model]: Model[K] extends number ? K : never;
}[keyof Model];
function Field({
  m,
  value,
  label,
  q = "len",
  change,
}: {
  m: Model;
  value: number;
  label: string;
  q?: Qty;
  change: (v: number) => void;
}) {
  const [draft, edit] = useState<string | null>(null);
  const u = units(m),
    factor = u.factor(q);
  const action = q === "force" || q === "moment";
  return (
    <label className="field">
      <span>
        {label}
        {action && <small>{u.label[q]}</small>}
      </span>
      <div>
        <input
          type="number"
          step="any"
          aria-label={label}
          value={draft ?? Number((value * factor).toPrecision(action ? 6 : 8))}
          onFocus={(e) => e.target.select()}
          onChange={(e) => {
            const raw = e.target.value;
            edit(raw);
            if (raw !== "" && Number.isFinite(+raw))
              change(Number((+raw / factor).toPrecision(12)));
          }}
          onBlur={() => edit(null)}
          onKeyDown={(e) => {
            if (e.key === "Enter") e.currentTarget.blur();
          }}
        />
        {!action && <small>{u.label[q]}</small>}
      </div>
    </label>
  );
}
export function Loads({
  m,
  load,
  change,
}: {
  m: Model;
  load: Load;
  change: (v: Partial<Load>) => void;
}) {
  return (
    <div className="fields loads">
      {loadFields.map(([key, label, q]) => (
        <Field
          key={key}
          {...{ m, label, q }}
          value={load[key]}
          change={(v) => change({ [key]: v })}
        />
      ))}
    </div>
  );
}
function Group({
  icon,
  title,
  children,
}: {
  icon: ReactNode;
  title: string;
  children: ReactNode;
}) {
  return (
    <details open className="group">
      <summary>
        {icon}
        {title}
        <ChevronDown className="arrow" />
      </summary>
      {children}
    </details>
  );
}
function Holes({ m, patch, r }: { r: Result | null } & Props) {
  const [radial, setRadial] = useState(false);
  const u = units(m);
  const save = (openings: Opening[]) => patch({ openings, qualified: false });
  function add() {
    const { w, h } = dimensions(m);
    const i = m.openings.length;
    const offset = 12 + Math.floor(i / 4) * 9;
    const center = [
      { x: w / 2 + offset, y: 0 },
      { x: 0, y: h / 2 + offset },
      { x: w / 2 + offset, y: h / 2 + offset },
      { x: w / 2 + offset, y: h / 2 },
    ][i % 4];
    save([...m.openings, { shape: "Circle", width: 6, height: 6, ...center }]);
  }
  return (
    <Group
      icon={<CircleDashed />}
      title={
        "Slab openings" +
        (m.openings.length ? " (" + m.openings.length + ")" : "")
      }
    >
      {m.openings.length > 0 && (
        <>
          <div className="seg kinds">
            <button
              className={!radial ? "active" : ""}
              onClick={() => setRadial(false)}
            >
              X / Y
            </button>
            <button
              className={radial ? "active" : ""}
              onClick={() => setRadial(true)}
            >
              Radius / angle
            </button>
          </div>
          <p>
            Centers from support origin.{" "}
            {radial ? "Angles increase counterclockwise from +X. " : ""}Amber
            lines show tangent projections.
          </p>
        </>
      )}
      {m.openings.map((o, i) => {
        const update = (p: Partial<Opening>) =>
          save(m.openings.map((a, j) => (i === j ? { ...a, ...p } : a)));
        const h = r?.holes[i],
          radius = Math.hypot(o.x, o.y),
          theta = Math.atan2(o.y, o.x);
        return (
          <section key={i} className="hole">
            <div className="between">
              <b>O{i + 1}</b>
              <select
                aria-label={"Opening " + (i + 1) + " shape"}
                value={o.shape}
                onChange={(e) =>
                  update({ shape: e.target.value as Opening["shape"] })
                }
              >
                <option>Circle</option>
                <option>Rectangle</option>
              </select>
              <button
                title={"Remove opening " + (i + 1)}
                onClick={() => save(m.openings.filter((_, j) => j !== i))}
              >
                <Trash2 />
              </button>
            </div>
            <div className="fields">
              {radial ? (
                <>
                  <Field
                    m={m}
                    label="Radius"
                    value={radius}
                    change={(v) => update(polar(Math.abs(v), theta))}
                  />
                  <Field
                    m={m}
                    label="Angle (°)"
                    value={theta * degrees}
                    q="number"
                    change={(v) => update(polar(radius, v / degrees))}
                  />
                </>
              ) : (
                <>
                  <Field
                    m={m}
                    label="Center X"
                    value={o.x}
                    change={(x) => update({ x })}
                  />
                  <Field
                    m={m}
                    label="Center Y"
                    value={o.y}
                    change={(y) => update({ y })}
                  />
                </>
              )}
              <Field
                m={m}
                label={o.shape === "Circle" ? "Hole diameter" : "Opening X"}
                value={o.width}
                change={(width) => update({ width })}
              />
              {o.shape === "Rectangle" && (
                <Field
                  m={m}
                  label="Opening Y"
                  value={o.height}
                  change={(height) => update({ height })}
                />
              )}
            </div>
            {h && (
              <p>
                {u.fmt(h.gap, "len")} clear ·{" "}
                {h.near
                  ? "Inside 4h"
                  : h.dropNear
                    ? "Drop zone only"
                    : "Outside 4h"}
              </p>
            )}
          </section>
        );
      })}
      <button
        className="addHole"
        disabled={m.openings.length >= 24}
        onClick={add}
      >
        <Plus />
        Add opening
      </button>
    </Group>
  );
}
export function Inputs({ m, patch, r }: Props & { r: Result | null }) {
  function field(k: Numbers, label: string, q: Qty = "len") {
    return (
      <Field
        key={k}
        {...{ label, m, q }}
        value={m[k]}
        change={(v) => patch({ [k]: v })}
      />
    );
  }
  const round = m.shape === "Circle",
    wall = m.shape === "Wall end",
    stud = m.kind === "Stud rails";
  return (
    <aside className="inputs card">
      <Group title="Factored loads" icon={<ArrowDownToLine />}>
        <Loads m={m} load={m} change={patch} />
        <p>
          At {wall ? "engaged length" : "support"} center. Positive Mₓ and Mᵧ
          increase stress toward +Y and +X, respectively.
        </p>
      </Group>
      <Group title="Support" icon={<Box />}>
        <div className="shapes">
          {(Object.keys(presets) as Model["shape"][]).map((a, i) => {
            const Icon = [Square, RectangleHorizontal, Circle, PanelLeftClose][
              i
            ];
            return (
              <button
                key={a}
                className={m.shape === a ? "chosen" : ""}
                onClick={() => {
                  if (m.shape !== a)
                    patch({ ...presets[a], shape: a, overrides: {} });
                }}
              >
                <Icon />
                {a}
              </button>
            );
          })}
        </div>
        <div className="fields">
          {field("width", round ? "Diameter" : wall ? "Engaged X" : "Width X")}
          {!round &&
            m.shape !== "Square" &&
            field("height", wall ? "Wall thickness" : "Width Y")}
          {!wall && (
            <label className="field">
              Location
              <select
                value={m.position}
                onChange={(e) =>
                  patch({
                    position: e.target.value as Model["position"],
                    overrides: {},
                  })
                }
              >
                {["Interior", "Edge", "Corner"].map((a) => (
                  <option key={a}>{a}</option>
                ))}
              </select>
            </label>
          )}
        </div>
        {wall ? (
          <p>
            Wall continues toward −X. Check the assumed cut at the back of the
            engaged length.
          </p>
        ) : (
          m.position !== "Interior" && (
            <p>
              Slab ends flush at −X{m.position === "Corner" ? " and −Y" : ""}.
            </p>
          )
        )}
      </Group>
      <Group title="Slab & concrete" icon={<Layers3 />}>
        <div className="fields">
          {field("h", "Thickness h")}
          {field("d", "Avg. depth d")}
          {field("fc", "Strength f′c", "stress")}
          <label className="switch">
            Drop panel
            <input
              type="checkbox"
              checked={m.drop}
              onChange={() => patch({ drop: !m.drop, overrides: {} })}
            />
          </label>
          {m.drop && (
            <>
              {field("dx", "Drop X")}
              {field("dy", "Drop Y")}
              {field("extra", "Added depth")}
            </>
          )}
        </div>
        {m.drop && (
          <p>
            Centered before clipping to free edges. Effective depth increases by
            the added thickness.
          </p>
        )}
      </Group>
      <Holes {...{ m, patch, r }} />
      <Group title="Shear reinforcement" icon={<Grip />}>
        <div className="seg kinds">
          {(["None", "Stud rails", "Stirrups"] as const).map((a) => (
            <button
              key={a}
              className={m.kind === a ? "active" : ""}
              onClick={() => {
                if (a !== m.kind)
                  patch({
                    kind: a,
                    qualified: false,
                    overrides: {},
                    ...(a === "Stirrups"
                      ? {
                          diameter: 0.375,
                          spacing: m.d / 2,
                          first: m.d / 2,
                          fy: 60000,
                        }
                      : {}),
                  });
              }}
            >
              {a}
            </button>
          ))}
        </div>
        {m.kind !== "None" && (
          <>
            <div className="fields">
              {field("diameter", stud ? "Stud diameter" : "Leg diameter")}
              {field("fy", "Yield fyt", "stress")}
              {field(
                "nx",
                round ? "Lines / quadrant" : "Lines along X",
                "number",
              )}
              {!round && field("ny", "Lines along Y", "number")}
              {field("rows", stud ? "Studs / rail" : "Rows", "number")}
              {field("first", "First offset")}
              {field("spacing", "Row spacing")}
              {!round && field("inset", "End inset")}
            </div>
            <p>
              {round
                ? "Lines extend radially."
                : "Line counts are per active face. Inset is measured from each end."}{" "}
              {stud ? "" : "Each line represents single stirrup legs."}
            </p>
            <label className="check">
              <input
                type="checkbox"
                checked={m.qualified}
                onChange={() => patch({ qualified: !m.qualified })}
              />
              I verified §22.6.6.2 detailing
              {stud ? " and shaft length ≤ 10 in" : ""}. Allow λs = 1 in the
              reinforced zone if eligible.
            </label>
          </>
        )}
      </Group>
    </aside>
  );
}

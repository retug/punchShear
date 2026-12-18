import { useState, useRef, useLayoutEffect } from "react";
import {
  ArrowUpDown,
  Box,
  Scan,
  Plus,
  Minus,
  Layers3,
  Eye,
  EyeOff,
  Maximize,
  Minimize,
  SquareDashed,
  ChartNoAxesCombined,
} from "lucide-react";
import { ink, ratio, signed, stations, stressRange, tip } from "./stress";
import { createScene } from "./scene";
import { type Result, type Section, sample } from "./engine";
import { type Model, units } from "./model";
import { colors, color, scale } from "./colors";

type Props = { m: Model; r: Result; s: Section };
function Plot({
  m,
  s,
  t,
  hover,
  scaleSections,
}: {
  scaleSections: Section[];
  m: Model;
  s: Section;
  t: number | null;
  hover: (t: number | null) => void;
}) {
  const u = units(m);
  const lo = Math.min(...scaleSections.map((a) => a.min.v)),
    hi = Math.max(...scaleSections.map((a) => a.max.v));
  const range = stressRange(...scaleSections);
  const y = (v: number) => 112 - 96 * range(v);
  const ticks =
    lo === 0 && hi === 0
      ? [0]
      : [Math.min(0, lo), Math.max(0, hi), 0].filter(
          (v, i, a) =>
            a.indexOf(v) === i && (v === 0 || Math.abs(y(v) - y(0)) > 14),
        );
  if (ticks.length === 2) ticks.push((ticks[0] + ticks[1]) / 2);
  const arrows = stations(s, 24);
  const x = (v: number) => (v / s.gross) * 600;
  const path = s.points
    .map(
      (p, i) =>
        (i && s.points[i - 1].run === p.run ? "L" : "M") +
        (p.s / s.gross) * 600 +
        "," +
        y(p.v),
    )
    .join(" ");
  const p = t === null ? s.peak : sample(s, t);
  const left = (p.s / s.gross) * 100 + "%";
  return (
    <div className="plot card">
      <div className="plotHeading">
        <h2>
          <ChartNoAxesCombined />
          Stress distribution
        </h2>
        <span className="sub">
          {s.name} · {u.label.stress}
        </span>
      </div>
      <div className="pointReadout">
        <span>
          {t === null ? "Peak" : "Point"}{" "}
          <b style={{ color: ink(p.v) }}>{signed(m, p.v)}</b>
        </span>
        <span>
          Direct <b>{signed(m, s.direct)}</b>
        </span>
        <span title="Stress from the two transferred moments">
          Δ from direct{" "}
          <b style={{ color: ink(p.v - s.direct) }}>
            {signed(m, p.v - s.direct, true)}
          </b>
        </span>
      </div>
      <div className="chart">
        <svg
          viewBox="0 0 600 128"
          preserveAspectRatio="none"
          aria-label="Shear stress vs distance along section"
        >
          <defs>
            <pattern
              id="cut"
              width="6"
              height="6"
              patternUnits="userSpaceOnUse"
              patternTransform="rotate(35)"
            >
              <rect width="6" height="6" fill="#fff4db" />
              <path d="M0 0V6" stroke="#edba63" strokeWidth="2" />
            </pattern>
          </defs>
          {s.gaps.map((g) => (
            <rect
              key={g.a.s}
              x={x(g.a.s)}
              width={x(g.b.s - g.a.s)}
              height={128}
              fill="url(#cut)"
            />
          ))}
          {ticks.map((v) => (
            <line
              key={v}
              x2="600"
              y1={y(v)}
              y2={y(v)}
              stroke={v === 0 ? "#41576c" : "#c5d2dd"}
              strokeDasharray={v === 0 ? "" : "4 4"}
              strokeWidth={v === 0 ? 1.4 : 1}
            />
          ))}
          {s.points.length < 30 &&
            s.points.map((q) => (
              <line
                key={q.s}
                x1={x(q.s)}
                x2={x(q.s)}
                y1="6"
                y2="124"
                stroke="#ccd9e1"
                strokeDasharray="2 4"
              />
            ))}
          {arrows.slice(1).map((q, i) => {
            const a = arrows[i],
              c = ink(a.v + q.v);
            if (a.run !== q.run) return null;
            return (
              <polygon
                key={q.s}
                points={[
                  [x(a.s), y(0)],
                  [x(a.s), y(a.v)],
                  [x(q.s), y(q.v)],
                  [x(q.s), y(0)],
                ].join(" ")}
                fill={c}
                opacity=".095"
              />
            );
          })}
          {arrows.map((q) => {
            const tip = y(q.v),
              head = Math.min(7, Math.abs(tip - y(0)) * 0.46) * Math.sign(q.v);
            return head === 0 ? null : (
              <g
                key={q.s}
                transform={"translate(" + x(q.s) + ",0)"}
                fill={ink(q.v)}
              >
                <line
                  y1={y(0)}
                  y2={tip + head / 2}
                  stroke={ink(q.v)}
                  strokeWidth="1.3"
                  vectorEffect="non-scaling-stroke"
                />
                <path
                  d={
                    "M0," +
                    tip +
                    "l" +
                    -head * 0.5 +
                    "," +
                    head +
                    "h" +
                    head +
                    "Z"
                  }
                />
              </g>
            );
          })}
          <defs>
            <linearGradient
              id="signedStroke"
              gradientUnits="userSpaceOnUse"
              x1="0"
              y1="0"
              x2="0"
              y2="128"
            >
              <stop offset={y(0) / 128} stopColor={ink(1)} />
              <stop offset={y(0) / 128} stopColor={ink(-1)} />
            </linearGradient>
          </defs>
          <path
            d={path}
            fill="none"
            stroke={s.demand ? "url(#signedStroke)" : ink(0)}
            strokeWidth="2.3"
            vectorEffect="non-scaling-stroke"
          />
          {s.demand > 0 &&
            arrows
              .filter((q) => q.v === 0)
              .map((q) => (
                <circle
                  key={q.s}
                  cx={x(q.s)}
                  cy={y(0)}
                  r="3.5"
                  fill="white"
                  stroke={ink(0)}
                />
              ))}
        </svg>
        {ticks.map((v) => (
          <span
            className="ytick"
            key={v}
            style={{ top: y(v) / 1.28 + "%", color: ink(v) }}
          >
            {signed(m, v)}
          </span>
        ))}
        {[0, 0.25, 0.5, 0.75, 1].map((v) => (
          <span key={v} className="xtick" style={{ left: v * 100 + "%" }}>
            {u.num(s.gross * v, "len", 1)}
          </span>
        ))}
        <span
          className="dot"
          style={{ left, top: y(p.v) / 1.28 + "%", background: ink(p.v) }}
        />
        {t !== null && (
          <div className="guide" style={{ left }}>
            <b style={{ transform: t > 0.55 ? "translateX(-100%)" : "" }}>
              {signed(m, p.v, true)} · {u.fmt(p.s, "len")}
            </b>
          </div>
        )}
        <div
          className="hit"
          onPointerMove={(e) => {
            const b = e.currentTarget.getBoundingClientRect();
            const at = (e.clientX - b.left) / b.width;
            hover(
              s.gaps.some((g) => at * s.gross > g.a.s && at * s.gross < g.b.s)
                ? null
                : at,
            );
          }}
          onPointerLeave={() => hover(null)}
        />
      </div>
      <div className="axisLabel">
        Distance along {s.gaps.length ? "gross " : ""}perimeter ({u.label.len})
        {s.gaps.length > 0 && (
          <span className="gapKey">
            Hatched · excluded {u.fmt(s.gross - s.b, "len")}
          </span>
        )}
      </div>
    </div>
  );
}
function Plan({
  m,
  r,
  s,
  t,
  arrows,
  reference,
}: Props & { t: number | null; arrows: boolean; reference: number }) {
  const pts = [
    ...r.sections.flatMap((a) => a.path),
    ...r.holes.flatMap((h) => h.boundary),
  ];
  const span =
    Math.max(...pts.map((p) => Math.max(Math.abs(p.x), Math.abs(p.y)))) * 1.22;
  const p = t === null ? s.peak : sample(s, t);
  return (
    <svg
      className="fallback"
      viewBox={[-span, -span, span * 2, span * 2].join(" ")}
    >
      {m.shape === "Circle" ? (
        <circle r={m.width / 2} fill="#a8b8c5" />
      ) : (
        <rect
          x={-m.width / 2}
          y={-(m.shape === "Square" ? m.width : m.height) / 2}
          width={m.width}
          height={m.shape === "Square" ? m.width : m.height}
          fill="#a8b8c5"
        />
      )}
      {r.rails.flat().map((q, i) => (
        <circle key={i} cx={q.x} cy={-q.y} r={m.diameter} fill="#536579" />
      ))}
      {r.holes.map((h) => (
        <polygon
          key={h.index}
          points={h.boundary.map((p) => p.x + "," + -p.y).join(" ")}
          fill="#fae3ba"
          stroke="#a05c09"
          strokeWidth={span * 0.007}
        />
      ))}
      {s.masks.flatMap((h) =>
        [h.start, h.end].map((theta) => (
          <line
            key={h.index + "-" + theta}
            x2={span * Math.cos(theta)}
            y2={-span * Math.sin(theta)}
            stroke="#a05c09"
            strokeWidth={span * 0.005}
            strokeDasharray={span * 0.03}
          />
        )),
      )}
      {r.sections.map((a) => (
        <g key={a.id}>
          {a.points.slice(1).map((b, i) => {
            const f = a.points[i];
            if (f.run !== b.run) return null;
            return (
              <line
                key={i}
                x1={f.x}
                y1={-f.y}
                x2={b.x}
                y2={-b.y}
                strokeWidth={span * (a === s ? 0.035 : 0.015)}
                stroke={color(a, f.v)}
                strokeLinecap="round"
              />
            );
          })}
        </g>
      ))}
      {arrows &&
        stations(s, 24).map((q) => {
          const b = tip(s, q, span * 0.19 * ratio(q.v, reference), true);
          const dx = b.x - q.x,
            dy = q.y - b.y,
            l = Math.hypot(dx, dy);
          const head = Math.min(span * 0.045, l * 0.5);
          return (
            <g
              key={q.s}
              transform={
                "translate(" +
                q.x +
                " " +
                -q.y +
                ") rotate(" +
                (Math.atan2(dy, dx) * 180) / Math.PI +
                ")"
              }
            >
              <line x2={l} stroke={ink(q.v)} strokeWidth={span * 0.009} />
              <path
                fill={ink(q.v)}
                d={"M" + l + ",0l-" + head + "," + head / 2 + "v-" + head + "Z"}
              />
            </g>
          );
        })}
      <circle cx={p.x} cy={-p.y} r={span * 0.025} />
    </svg>
  );
}
export function Viewer({ m, r, s }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null),
    overlay = useRef<HTMLCanvasElement>(null),
    tag = useRef<HTMLSpanElement>(null),
    axis = useRef<SVGSVGElement>(null);
  const scene = useRef<ReturnType<typeof createScene> | null>(null);
  const [t, hover] = useState<number | null>(null),
    [arrows, setArrows] = useState(true),
    [shared, setShared] = useState(false),
    [plan, setPlan] = useState(false),
    [slab, setSlab] = useState(true),
    [steel, setSteel] = useState(true),
    [full, setFull] = useState(false),
    [fallback, setFallback] = useState(false);
  useLayoutEffect(() => {
    try {
      scene.current = createScene(
        canvas.current!,
        overlay.current!,
        tag.current!,
        axis.current!,
        hover,
      );
    } catch {
      setFallback(true);
    }
    return () => scene.current?.destroy();
  }, []);
  useLayoutEffect(() => {
    scene.current?.update(m, r, s, slab, steel, plan, arrows, shared);
  }, [m, r, s, slab, steel, plan, arrows, shared]);
  useLayoutEffect(() => {
    scene.current?.mark(m, t);
  }, [t, m, s, plan, slab, steel, arrows, shared]);
  const u = units(m);
  const reference = shared
    ? Math.max(...r.sections.map((a) => a.demand))
    : s.demand;

  return (
    <main
      className={full ? "expanded" : ""}
      onKeyDown={(e) => {
        if (e.key === "Escape") setFull(false);
      }}
    >
      <div className="viewer card">
        <div className="viewHeader">
          {!fallback ? (
            <div className="seg">
              <button
                className={!plan ? "active" : ""}
                onClick={() => setPlan(false)}
              >
                <Box />
                3D view
              </button>
              <button
                className={plan ? "active" : ""}
                onClick={() => setPlan(true)}
              >
                <SquareDashed />
                Plan
              </button>
            </div>
          ) : (
            <small>Plan only · WebGL unavailable</small>
          )}
          <div className="tools">
            <button
              className="vectorButton"
              title="Toggle signed stress arrows"
              aria-pressed={arrows}
              onClick={() => setArrows(!arrows)}
            >
              <ArrowUpDown />
              <span>Arrows</span>
            </button>
            {!fallback && (
              <>
                <button
                  title="Toggle slab"
                  aria-pressed={slab}
                  onClick={() => setSlab(!slab)}
                >
                  <Layers3 />
                </button>
                {r.rails.length > 0 && (
                  <button
                    title="Toggle reinforcement"
                    aria-pressed={steel}
                    onClick={() => setSteel(!steel)}
                  >
                    {steel ? <Eye /> : <EyeOff />}
                  </button>
                )}
              </>
            )}
            <button
              title={full ? "Exit expanded view" : "Expand view"}
              onClick={() => setFull(!full)}
            >
              {full ? <Minimize /> : <Maximize />}
            </button>
          </div>
        </div>
        <div className="stage">
          <canvas ref={canvas} aria-label="Interactive punching shear model" />
          <canvas ref={overlay} aria-hidden="true" className="stressOverlay" />
          {!fallback && <span className="tag" ref={tag} />}
          {fallback && <Plan {...{ m, r, s, t, arrows, reference }} />}
        </div>
        {!fallback && (
          <>
            <div className="zoom tools">
              <button title="Zoom in" onClick={() => scene.current?.zoom(1.22)}>
                <Plus />
              </button>
              <button
                title="Zoom out"
                onClick={() => scene.current?.zoom(0.82)}
              >
                <Minus />
              </button>
              <button
                title="Fit model"
                onClick={() => scene.current?.fit(plan)}
              >
                <Scan />
              </button>
            </div>
            <svg className="axis" ref={axis} viewBox="-40 -40 80 80">
              {["X", "Y", "Z"].map((a, i) => (
                <g key={a} color={["#d35745", "#138b72", "#376fc8"][i]}>
                  <line stroke="currentColor" strokeWidth="2" />
                  <text
                    textAnchor="middle"
                    fill="currentColor"
                    fontWeight="700"
                    fontSize="11"
                  >
                    {a}
                  </text>
                </g>
              ))}
            </svg>
          </>
        )}
        {arrows ? (
          <div className="vectorLegend">
            <div className="vectorValues">
              <b>{s.name}</b>
              <span style={{ color: ink(s.min.v) }}>
                Min {signed(m, s.min.v)}
              </span>
              <span style={{ color: ink(s.max.v) }}>
                Max {signed(m, s.max.v)} {u.label.stress}
              </span>
            </div>
            <div className="vectorKey">
              <span>
                {plan || fallback
                  ? "Out + / In −"
                  : "↑ +Z positive   ↓ −Z negative"}
              </span>
              <select
                aria-label="Arrow length reference"
                title="Arrow lengths scale linearly from zero to the selected peak magnitude"
                value={shared ? "all" : "active"}
                onChange={(e) => setShared(e.target.value === "all")}
              >
                <option value="active">Section peak</option>
                <option value="all">All sections</option>
              </select>
            </div>
          </div>
        ) : (
          <div className="legend">
            <div>
              <b>{s.name}</b>
              <span>Shear stress ({u.label.stress})</span>
            </div>
            <div
              className="bar"
              style={{
                background:
                  s.min.v === s.max.v
                    ? colors[2]
                    : "linear-gradient(90deg," + colors.join(",") + ")",
              }}
            >
              <i
                style={{
                  left:
                    100 * scale(s, t === null ? s.peak.v : sample(s, t).v) +
                    "%",
                }}
              />
            </div>
            <div>
              {[0, 0.25, 0.5, 0.75, 1].map((v) => (
                <span key={v}>
                  {u.num(
                    s.min.v + v * (s.max.v - s.min.v),
                    "stress",
                    m.units === "SI" ? 3 : 1,
                  )}
                </span>
              ))}
            </div>
          </div>
        )}
      </div>
      <Plot
        {...{ m, s, t, hover }}
        scaleSections={arrows && shared ? r.sections : [s]}
      />
    </main>
  );
}

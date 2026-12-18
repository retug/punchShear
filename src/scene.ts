import clipping from "polygon-clipping";
import type { Polygon } from "polygon-clipping";
import * as T from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { type Section, type Result, project, sample } from "./engine";
import { type Model } from "./model";
import { dimensions, dist, mix } from "./geometry";
import { color } from "./colors";
import { diagram, signed, type Station } from "./stress";

export function createScene(
  canvas: HTMLCanvasElement,
  overlay: HTMLCanvasElement,
  tag: HTMLElement,
  axis: SVGSVGElement,
  onHover: (t: number | null) => void,
) {
  const renderer = new T.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: true,
  });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  const scene = new T.Scene(),
    cam = new T.OrthographicCamera(-1, 1, 1, -1, 0.01, 100000);
  cam.up.set(0, 0, 1);
  cam.position.set(200, -320, 220);
  const controls = new OrbitControls(cam, canvas);
  controls.minZoom = 0.32;
  controls.maxZoom = 16;
  controls.maxPolarAngle = Math.PI * 0.88;
  const sunlight = new T.DirectionalLight(0xfffbf4, 2.17);
  sunlight.position.set(-3, -5, 9);
  scene.add(new T.HemisphereLight(0xffffff, 0xa9b7cd, 1.72), sunlight);
  const model = new T.Group();
  scene.add(model);
  const cursor = new T.Mesh(
    new T.SphereGeometry(1, 20, 16),
    new T.MeshBasicMaterial({ color: 0x142338, depthTest: false }),
  );
  cursor.renderOrder = 100;
  scene.add(cursor);
  const center = new T.Vector3();
  let span = 1,
    current: Section | undefined,
    plane = 0,
    plan = false;
  let surfaces: T.Mesh[] = [];
  let glyphs: ReturnType<typeof diagram> | null = null;
  let probe: Station | null = null;
  const ray = new T.Raycaster();
  function draw() {
    if (!current) return;
    cursor.scale.setScalar((span * 0.009) / cam.zoom);
    renderer.render(scene, cam);
    glyphs?.draw((x, y, z) => {
      const p = new T.Vector3(x, y, plane + z).project(cam);
      return {
        x: ((1 + p.x) * canvas.clientWidth) / 2,
        y: ((1 - p.y) * canvas.clientHeight) / 2,
      };
    }, probe);
    const pos = cursor.position.clone().project(cam);
    tag.style.left = (pos.x + 1) * 50 + "%";
    tag.style.top = (1 - pos.y) * 50 + "%";
    const origin = new T.Vector3().project(cam);
    [
      new T.Vector3(1, 0, 0),
      new T.Vector3(0, 1, 0),
      new T.Vector3(0, 0, 1),
    ].forEach((v, i) => {
      const dir = v.project(cam).sub(origin);
      const x = (dir.x * cam.right) / cam.zoom,
        y = (-dir.y * cam.top) / cam.zoom;
      const g = axis.children[i];
      g.setAttribute("opacity", Math.hypot(x, y) < 0.1 ? "0" : "1");
      g.children[0].setAttribute("x2", String(x * 21));
      g.children[0].setAttribute("y2", String(y * 21));
      g.children[1].setAttribute("x", String(x * 30));
      g.children[1].setAttribute("y", String(y * 30 + 3));
    });
  }
  function resize() {
    const a = canvas.clientWidth,
      b = canvas.clientHeight;
    if (!a || !b) return;
    renderer.setSize(a, b, false);
    cam.right = Math.max(
      (glyphs ? 0.91 : 0.8) * span,
      ((glyphs ? 0.73 : 0.615) * span * a) / b,
    );
    cam.top = (cam.right * b) / a;
    cam.left = -cam.right;
    cam.bottom = -cam.top;
    cam.updateProjectionMatrix();
    draw();
  }
  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  controls.addEventListener("change", draw);
  function dispose() {
    model.traverse((o) => {
      if (o instanceof T.Mesh || o instanceof T.Line) {
        o.geometry.dispose();
        o.material.dispose();
      }
      if (o instanceof T.InstancedMesh) o.dispose();
    });
    model.clear();
    surfaces = [];
  }
  function add<TObj extends T.Object3D>(obj: TObj, x = 0, y = 0, z = 0) {
    obj.position.set(x, y, z);
    model.add(obj);
    return obj;
  }
  function solid(
    geo: T.BufferGeometry,
    x: number,
    y: number,
    z: number,
    paint: string,
    opacity = 1,
  ) {
    const mesh = add(
      new T.Mesh(
        geo,
        new T.MeshStandardMaterial({
          color: paint,
          transparent: opacity < 1,
          opacity,
          depthWrite: opacity === 1,
          roughness: 0.84,
        }),
      ),
      x,
      y,
      z,
    );
    const edge = add(
      new T.LineSegments(
        new T.EdgesGeometry(geo, 24),
        new T.LineBasicMaterial({
          color: opacity === 1 ? 0x68788a : 0x708ca7,
          transparent: true,
          opacity: opacity === 1 ? 0.68 : 0.48,
        }),
      ),
      x,
      y,
      z,
    );
    edge.renderOrder = 2;
    return mesh;
  }
  function fit(top: boolean) {
    plan = top;
    cam.position
      .copy(center)
      .add(
        new T.Vector3(
          ...(top ? [0, -0.0001, 1] : [0.74, -1, 0.87]),
        ).multiplyScalar(span * 3),
      );
    controls.target.copy(center);
    controls.enableRotate = !top;
    cam.zoom = 1;
    cam.updateProjectionMatrix();
    controls.update();
    draw();
  }
  function update(
    m: Model,
    r: Result,
    s: Section,
    showSlab: boolean,
    showSteel: boolean,
    top: boolean,
    arrows: boolean,
    shared: boolean,
  ) {
    dispose();
    current = s;
    const { w, h, round, left, bottom, wall, d } = dimensions(m);
    const points = [
      ...r.sections.flatMap((a) => a.path),
      ...r.holes.flatMap((h) => h.boundary),
    ];

    const loX = Math.min(...points.map((p) => p.x)),
      hiX = Math.max(...points.map((p) => p.x));
    const loY = Math.min(...points.map((p) => p.y)),
      hiY = Math.max(...points.map((p) => p.y));
    const size = Math.max(hiX - loX, hiY - loY, d * 2);
    const focus = arrows && !shared;
    const selected = [...s.path, ...r.holes.flatMap((o) => o.boundary)];
    const x0view = Math.min(...selected.map((p) => p.x)),
      x1view = Math.max(...selected.map((p) => p.x));
    const y0view = Math.min(...selected.map((p) => p.y)),
      y1view = Math.max(...selected.map((p) => p.y));
    const viewSize = focus
      ? Math.min(
          size,
          Math.max(
            x1view - x0view,
            y1view - y0view,
            1.55 * Math.max(s.bx, s.by),
          ),
        )
      : size;
    const changed = viewSize !== span || plan !== top;
    span = viewSize;
    center.set((loX + hiX) / 2, (loY + hiY) / 2, -d * 0.32);
    const thick = m.h + (m.drop ? m.extra : 0);
    const reference = shared
      ? Math.max(...r.sections.map((a) => a.demand))
      : s.demand;
    const amplitude = span * (top ? 0.14 : 0.25);
    if (focus) {
      center.x = (x0view + x1view) / 2;
      center.y = (y0view + y1view) / 2;
    }
    plane = s.d - (s.id === "drop" ? m.h : thick);
    if (arrows)
      center.z =
        plane +
        (amplitude * (Math.max(0, s.max.v) + Math.min(0, s.min.v))) /
          (2 * (reference || 1));
    glyphs = arrows ? diagram(overlay, m, s, reference, top, amplitude) : null;
    overlay.hidden = !arrows;
    cursor.visible = !arrows;
    tag.hidden = arrows;
    const margin = size * 0.13;
    const cut = (w: number, h: number, th: number, z: number) => {
      const x = Math.max(-w / 2, left),
        y = Math.max(-h / 2, bottom);
      if (r.holes.length) {
        const paths: Polygon[] = r.holes.map((h) => [
          h.boundary.map((p) => [p.x, p.y]),
        ]);
        const pieces = clipping.difference(
          [
            [
              [x, y],
              [w / 2, y],
              [w / 2, h / 2],
              [x, h / 2],
            ],
          ],
          ...paths,
        );
        for (const [outside, ...voids] of pieces) {
          const shape = new T.Shape(
            outside.map(([x, y]) => new T.Vector2(x, y)),
          );
          shape.holes = voids.map(
            (path) => new T.Path(path.map(([x, y]) => new T.Vector2(x, y))),
          );
          solid(
            new T.ExtrudeGeometry(shape, { depth: th, bevelEnabled: false }),
            0,
            0,
            z - th / 2,
            "#9ab9d2",
            0.105,
          );
        }
        return;
      }
      solid(
        new T.BoxGeometry(w / 2 - x, h / 2 - y, th),
        (x + w / 2) / 2,
        (y + h / 2) / 2,
        z,
        "#9ab9d2",
        0.105,
      );
    };
    if (showSlab) {
      cut(
        (Math.max(hiX, -loX) + margin) * 2,
        (Math.max(hiY, -loY) + margin) * 2,
        m.h,
        -m.h / 2,
      );
      if (m.drop) cut(m.dx, m.dy, m.extra, -m.h - m.extra / 2);
    }

    function guide(pts: T.Vector3[], dashed = true) {
      const material = dashed
        ? new T.LineDashedMaterial({
            color: 0xa16106,
            dashSize: span * 0.018,
            gapSize: span * 0.012,
            depthTest: false,
            transparent: true,
          })
        : new T.LineBasicMaterial({
            color: 0xac690b,
            depthTest: false,
            transparent: true,
          });
      const line = add(
        new T.Line(new T.BufferGeometry().setFromPoints(pts), material),
      );
      line.computeLineDistances();
      line.renderOrder = 11;
    }
    for (const o of r.holes) {
      const ring = o.boundary.map((p) => new T.Vector3(p.x, p.y, 0));
      guide([...ring, ring[0]], false);
      const voidShape = new T.Shape(
        o.boundary.map((p) => new T.Vector2(p.x, p.y)),
      );
      const cap = add(
        new T.Mesh(
          new T.ShapeGeometry(voidShape),
          new T.MeshBasicMaterial({
            color: 0xffb638,
            side: T.DoubleSide,
            opacity: 0.3,
            depthWrite: false,
            transparent: true,
          }),
        ),
      );
      cap.renderOrder = 7;
      if (!top && showSlab)
        guide([...ring, ring[0]].map((p) => p.clone().setZ(-m.h)));
    }
    for (const o of s.masks) {
      const len =
        Math.max(
          ...r.sections.flatMap((sec) =>
            sec.path.map((p) => Math.hypot(p.x, p.y)),
          ),
          o.radius,
        ) * 1.07;
      for (const angle of [o.start, o.end])
        guide([
          new T.Vector3(0, 0, plane),
          new T.Vector3(len * Math.cos(angle), len * Math.sin(angle), plane),
        ]);
    }
    for (const g of s.gaps)
      guide([
        new T.Vector3(g.a.x, g.a.y, plane),
        new T.Vector3(g.b.x, g.b.y, plane),
      ]);
    const above = top || arrows ? 0 : span * 0.23,
      below = span * 0.28;
    const colHeight = thick + above + below;
    const x0 = wall ? -w / 2 - margin : -w / 2;
    const col = solid(
      round
        ? new T.CylinderGeometry(w / 2, w / 2, colHeight, 80)
        : new T.BoxGeometry(w / 2 - x0, h, colHeight),
      (w / 2 + x0) / 2,
      0,
      above - colHeight / 2,
      arrows ? "#d4dee6" : "#c1cbd4",
    );
    if (round) {
      col.rotation.x = Math.PI / 2;
      model.children.at(-1)!.rotation.x = Math.PI / 2;
    }
    if (showSteel && r.rails.length) {
      const studs = m.kind === "Stud rails";
      const radius = m.diameter * 0.5;
      const rods = r.rails.flat();
      const cylinder = (radius: number, height: number, z: number) => {
        const geo = new T.CylinderGeometry(radius, radius, height, 12);
        geo.rotateX(Math.PI / 2);
        const obj = add(
          new T.InstancedMesh(
            geo,
            new T.MeshStandardMaterial({
              color: arrows ? "#889bad" : "#465a6f",
              metalness: 0.22,
              roughness: 0.52,
            }),
            rods.length,
          ),
        );
        rods.forEach((p, i) =>
          obj.setMatrixAt(i, new T.Matrix4().makeTranslation(p.x, p.y, z)),
        );
      };
      cylinder(radius, d, -thick / 2);
      if (studs) {
        cylinder(1.65 * m.diameter, radius, -(thick - d) / 2);
        cylinder(1.65 * m.diameter, radius, -(thick + d) / 2);
        for (const line of r.rails) {
          const a = line[0],
            b = line.at(-1)!,
            mid = mix(a, b, 0.5);
          const rail = add(
            new T.Mesh(
              new T.BoxGeometry(
                dist(a, b) + 3 * m.diameter,
                2 * m.diameter,
                radius,
              ),
              new T.MeshStandardMaterial({
                color: arrows ? "#93a6b9" : "#536579",
              }),
            ),
            mid.x,
            mid.y,
            -(thick + d) / 2,
          );
          rail.rotation.z = Math.atan2(b.y - a.y, b.x - a.x);
        }
      }
    }
    for (const section of r.sections) {
      const active = section.id === s.id;
      const low = section.id === "drop" ? -m.h : -thick,
        high = low + section.d;
      if (active) plane = high;
      const vertices: number[] = [],
        paints: number[] = [];
      const line: T.Vector3[] = [];
      for (let i = 1; i < section.points.length; i++) {
        const a = section.points[i - 1],
          b = section.points[i];
        if (a.run !== b.run) continue;
        const n = Math.max(
          1,
          Math.ceil(
            (Math.abs(b.v - a.v) / (section.max.v - section.min.v || 1)) * 48,
          ),
        );
        const nx = (b.y - a.y) / (b.s - a.s),
          ny = (a.x - b.x) / (b.s - a.s);
        function vertex(t: number, z: number, off = 0, shade = 1) {
          const p = mix(a, b, t);
          vertices.push(p.x + nx * off, p.y + ny * off, z);
          const c = new T.Color(
            color(section, a.v + (b.v - a.v) * t),
          ).multiplyScalar(shade);
          paints.push(c.r, c.g, c.b);
        }
        const width = span * (active ? 0.007 : 0.0045);
        for (let j = 0; j < n; j++) {
          const u = j / n,
            v = (j + 1) / n;
          if (!top) {
            vertex(u, low, 0, 0.64);
            vertex(v, low, 0, 0.64);
            vertex(u, high);
            vertex(v, low, 0, 0.64);
            vertex(v, high);
            vertex(u, high);
          }
          vertex(u, high, -width);
          vertex(v, high, -width);
          vertex(u, high, width);
          vertex(v, high, -width);
          vertex(v, high, width);
          vertex(u, high, width);
        }
        line.push(new T.Vector3(a.x, a.y, high), new T.Vector3(b.x, b.y, high));
      }
      const geo = new T.BufferGeometry();
      geo.setAttribute("position", new T.Float32BufferAttribute(vertices, 3));
      geo.setAttribute("color", new T.Float32BufferAttribute(paints, 3));
      const band = add(
        new T.Mesh(
          geo,
          new T.MeshBasicMaterial({
            vertexColors: true,
            side: T.DoubleSide,
            transparent: true,
            opacity: arrows ? (active ? 0.13 : 0.2) : active ? 0.97 : 0.72,
            depthWrite: false,
          }),
        ),
      );
      band.renderOrder = active ? 5 : 3;
      band.userData.section = section.id;
      if (active) surfaces.push(band);

      if (!top)
        add(
          new T.LineSegments(
            new T.BufferGeometry().setFromPoints(
              line.map((v) => v.clone().setZ(low)),
            ),
            new T.LineBasicMaterial({
              color: 0x415775,
              transparent: true,
              opacity: arrows ? 0.17 : 0.48,
            }),
          ),
        ).renderOrder = 6;
    }
    if (changed) fit(top);
    else {
      cam.position.add(center.clone().sub(controls.target));
      controls.target.copy(center);
      controls.update();
    }
    resize();
  }
  function mark(m: Model, t: number | null) {
    if (!current) return;
    const p = t === null ? current.peak : sample(current, t);
    probe = t === null ? null : p;
    cursor.position.set(p.x, p.y, plane);
    tag.textContent = (t === null ? "Peak  " : "") + signed(m, p.v, true);
    draw();
  }
  function move(e: PointerEvent) {
    if (!current || e.buttons) return;
    const box = canvas.getBoundingClientRect();
    const station = glyphs?.hit({
      x: e.clientX - box.left,
      y: e.clientY - box.top,
    });
    if (station != null) {
      onHover(station);
      return;
    }
    ray.setFromCamera(
      new T.Vector2(
        ((e.clientX - box.x) / box.width) * 2 - 1,
        1 - ((e.clientY - box.y) / box.height) * 2,
      ),
      cam,
    );
    const hit = ray.intersectObjects(surfaces)[0];
    onHover(hit ? project(current, hit.point) : null);
  }
  const leave = () => onHover(null);
  canvas.addEventListener("pointermove", move);
  canvas.addEventListener("pointerleave", leave);
  return {
    update,
    mark,
    fit,
    zoom: (f: number) => {
      cam.zoom = T.MathUtils.clamp(cam.zoom * f, 0.32, 16);
      cam.updateProjectionMatrix();
      draw();
    },
    destroy: () => {
      canvas.removeEventListener("pointermove", move);
      canvas.removeEventListener("pointerleave", leave);
      observer.disconnect();
      dispose();
      controls.dispose();
      cursor.material.dispose();
      cursor.geometry.dispose();
      renderer.dispose();
    },
  };
}

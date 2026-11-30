import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";

import { CAST } from "./cast";
import { HEART_ROOTS, rootRadius } from "./Heartwood";
import type { CastView, Live } from "./GroveWorld";
import type { CastId } from "./level1";
import { REGIONS, SCATTER, heightAt, mulberry } from "./map";

/**
 * The mycelium: fine glowing fibres in the forest floor that join every tree, mushroom, the
 * cast and the Heartwood into one living web. It stays faint — just enough to show that
 * everything is connected — and light drifts along it. The more the grove is connected
 * (the safer the cast feel), the brighter the whole web; each mushroom's own fibre glows
 * with its own trust.
 */

/** Fibres sit in the moss, peeking out where the ground dips. */
const LIFT = 0.12;

type Net = { lines: THREE.BufferGeometry; cords: THREE.BufferGeometry };

/** Where line segments are collected: two points per segment, and how far along each is. */
type Sink = { pos: number[]; along: number[] };

const sinkGeometry = ({ pos, along }: Sink) => {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("along", new THREE.Float32BufferAttribute(along, 1));
  return g;
};

/**
 * A mycelium cord the way it really grows: not one tube but a loose bundle of fine hairs
 * that braid along the same route, drift apart in the middle and gather again at each end,
 * with short side hairs branching off.
 */
function hairBundle(
  route: THREE.Vector3[],
  count: number,
  spread: number,
  rnd: () => number,
  d0: number,
  sink: Sink,
  lift: number,
  /** Follow the route's own height (over a root) instead of lying on the ground. */
  follow = false,
) {
  const curve = new THREE.CatmullRomCurve3(route);
  const len = curve.getLength();
  const m = Math.max(8, Math.round(len / 0.3));
  const P = curve.getSpacedPoints(m);
  const push = (
    ax: number,
    az: number,
    bx: number,
    bz: number,
    da: number,
    db: number,
    yo: number,
    ia: number,
    ib: number,
  ) => {
    const y = (x: number, z: number, i: number) =>
      (follow ? Math.max(P[i].y, heightAt(x, z)) : heightAt(x, z)) + lift + yo;
    sink.pos.push(ax, y(ax, az, ia), az, bx, y(bx, bz, ib), bz);
    sink.along.push(da, db);
  };
  const perp = (i: number) => {
    const a = P[Math.max(0, i - 1)];
    const b = P[Math.min(m, i + 1)];
    const l = Math.hypot(b.x - a.x, b.z - a.z) || 1;
    return [-(b.z - a.z) / l, (b.x - a.x) / l];
  };
  for (let h = 0; h < count; h++) {
    const a1 = rnd() * Math.PI * 2;
    const a2 = rnd() * Math.PI * 2;
    const f1 = 1 + rnd() * 2.5;
    const f2 = 4 + rnd() * 6;
    const bias = (rnd() - 0.5) * 0.7;
    const yo = rnd() * 0.04;
    let px = 0;
    let pz = 0;
    for (let i = 0; i <= m; i++) {
      const t = i / m;
      const env = Math.pow(Math.sin(t * Math.PI), 0.7);
      const off =
        spread *
        env *
        (bias + Math.sin(t * f1 * Math.PI + a1) * 0.5 + Math.sin(t * f2 * Math.PI + a2) * 0.18);
      const [nx, nz] = perp(i);
      const x = P[i].x + nx * off;
      const z = P[i].z + nz * off;
      if (i) push(px, pz, x, z, d0 + len * ((i - 1) / m), d0 + len * t, yo, i - 1, i);
      px = x;
      pz = z;
    }
  }
  // Side hairs: short wisps reaching out from the bundle.
  const sides = Math.round(len * (0.5 + count * 0.12) * (0.6 + rnd() * 0.6));
  for (let k = 0; k < sides; k++) {
    const i = 1 + Math.floor(rnd() * (m - 1));
    const [nx, nz] = perp(i);
    const side = rnd() > 0.5 ? 1 : -1;
    const reach = 0.15 + rnd() * 0.55;
    const tx = P[Math.min(m, i + 1)].x - P[i].x;
    const tz = P[Math.min(m, i + 1)].z - P[i].z;
    const tl = Math.hypot(tx, tz) || 1;
    const lean = (rnd() - 0.3) * 0.8;
    let x = P[i].x;
    let z = P[i].z;
    const da = d0 + len * (i / m);
    for (let j = 1; j <= 3; j++) {
      const r = (reach * j) / 3;
      const bend = Math.sin((j / 3) * 1.6) * 0.4;
      const x2 = P[i].x + (nx * side + (tx / tl) * (lean + bend * side * 0.3)) * r;
      const z2 = P[i].z + (nz * side + (tz / tl) * (lean + bend * side * 0.3)) * r;
      push(x, z, x2, z2, da, da + r, 0.01, i, i);
      x = x2;
      z = z2;
    }
  }
}

/** Grows the web once: a spanning tree from the Heartwood through the forest, plus fuzz. */
function growNet(): Net {
  const rnd = mulberry(41);
  const pts: { x: number; z: number }[] = [{ x: 0, z: 0 }];
  SCATTER.trees.forEach((t, i) => i % 2 === 0 && pts.push({ x: t.x, z: t.z }));
  SCATTER.shrooms.forEach((s) => pts.push({ x: s.x, z: s.z }));
  REGIONS.forEach((r) => pts.push({ x: r.x, z: r.z }));

  // Prim's spanning tree from the Heartwood: each point joins its nearest grown neighbour.
  const n = pts.length;
  const inTree = new Array<boolean>(n).fill(false);
  const best = new Array<number>(n).fill(Infinity);
  const parent = new Array<number>(n).fill(-1);
  best[0] = 0;
  for (let k = 0; k < n; k++) {
    let u = -1;
    for (let i = 0; i < n; i++) if (!inTree[i] && (u < 0 || best[i] < best[u])) u = i;
    inTree[u] = true;
    for (let v = 0; v < n; v++) {
      if (inTree[v]) continue;
      const d = Math.hypot(pts[u].x - pts[v].x, pts[u].z - pts[v].z);
      if (d < best[v]) {
        best[v] = d;
        parent[v] = u;
      }
    }
  }
  // Distance from the Heartwood along the web, and how much hangs off each branch.
  const children: number[][] = Array.from({ length: n }, () => []);
  for (let v = 1; v < n; v++) children[parent[v]].push(v);
  const dist = new Array<number>(n).fill(0);
  const seen: number[] = [];
  const stack = [0];
  while (stack.length) {
    const u = stack.pop()!;
    seen.push(u);
    for (const c of children[u]) {
      dist[c] = dist[u] + Math.hypot(pts[u].x - pts[c].x, pts[u].z - pts[c].z);
      stack.push(c);
    }
  }
  const load = new Array<number>(n).fill(1);
  for (let i = seen.length - 1; i > 0; i--) load[parent[seen[i]]] += load[seen[i]];

  const y = (x: number, z: number) => heightAt(x, z) + LIFT;
  // Fine hyphae, and the bundled cords between places.
  const fuzz: Sink = { pos: [], along: [] };
  const cordSink: Sink = { pos: [], along: [] };
  const { pos, along } = fuzz;

  /** A wandering fibre from a to b; with `draw`, also lays it down as a single hair. */
  const fibre = (ax: number, az: number, bx: number, bz: number, d0: number, draw = true) => {
    const len = Math.hypot(bx - ax, bz - az) || 1;
    const steps = Math.max(2, Math.round(len / 1.2));
    const sx = -(bz - az) / len;
    const sz = (bx - ax) / len;
    const wob = (rnd() - 0.5) * 0.3 * len;
    const out = [new THREE.Vector3(ax, y(ax, az), az)];
    for (let s = 1; s <= steps; s++) {
      const t = s / steps;
      const side = Math.sin(t * Math.PI) * wob + (s < steps ? (rnd() - 0.5) * 0.4 : 0);
      const x = ax + (bx - ax) * t + sx * side;
      const z = az + (bz - az) * t + sz * side;
      const p = out[out.length - 1];
      if (draw) {
        pos.push(p.x, p.y, p.z, x, y(x, z), z);
        along.push(d0 + len * ((s - 1) / steps), d0 + len * t);
      }
      out.push(new THREE.Vector3(x, y(x, z), z));
    }
    return out;
  };

  for (let v = 1; v < n; v++) {
    const u = parent[v];
    const route = fibre(pts[u].x, pts[u].z, pts[v].x, pts[v].z, dist[u], false);
    // Busier branches, nearer the Heartwood, carry more hairs.
    const heavy = Math.min(1, Math.log2(load[v]) / 7);
    hairBundle(route, 2 + Math.round(heavy * 5), 0.2 + heavy * 0.4, rnd, dist[u], cordSink, LIFT);
  }
  // Fine hyphae fanning out round every node, for the fuzzy, living look.
  for (let v = 0; v < n; v++) {
    const fans = 2 + Math.floor(rnd() * 3);
    for (let f = 0; f < fans; f++) {
      const a = rnd() * Math.PI * 2;
      const l = 0.7 + rnd() * 1.8;
      fibre(pts[v].x, pts[v].z, pts[v].x + Math.cos(a) * l, pts[v].z + Math.sin(a) * l, dist[v]);
    }
  }
  return { lines: sinkGeometry(fuzz), cords: sinkGeometry(cordSink) };
}

let NET: Net | null = null;
const net = () => (NET ??= growNet());

const VERT = `
  attribute float along;
  varying float vAlong;
  void main() {
    vAlong = along;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

// A faint glow, with soft light drifting along the fibre. `energy` is how connected it is.
const FRAG = `
  uniform float time;
  uniform float energy;
  uniform float strength;
  uniform vec3 tint;
  varying float vAlong;
  void main() {
    float drift = pow(0.5 + 0.5 * sin(vAlong * 0.5 - time * (0.8 + energy * 1.6)), 6.0);
    float a = strength * (0.45 + energy * 0.6 + drift * (0.4 + energy * 0.8));
    gl_FragColor = vec4(tint * a, 1.0);
  }
`;

function fibreMaterial(tint: THREE.Color, strength: number) {
  return new THREE.ShaderMaterial({
    vertexShader: VERT,
    fragmentShader: FRAG,
    uniforms: {
      time: { value: 0 },
      energy: { value: 0 },
      strength: { value: strength },
      tint: { value: tint },
    },
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });
}

/** One mushroom's own fibre: from where it stands into the web (or home to the Heartwood). */
function castFibre(at: THREE.Vector3) {
  const home = Math.hypot(at.x, at.z) < 16;
  const rnd = mulberry(Math.round(at.x * 97 + at.z * 13));
  const sink: Sink = { pos: [], along: [] };
  if (home) {
    // In the glade: run to the nearest of the Heartwood's roots, then along its back into
    // the trunk, so the hairs join the tree instead of stopping short of it.
    const angle = Math.atan2(at.z, at.x);
    const root = HEART_ROOTS.reduce(
      (best, c) => {
        const tip = c.getPointAt(1);
        const d = Math.abs(
          Math.atan2(
            Math.sin(Math.atan2(tip.z, tip.x) - angle),
            Math.cos(Math.atan2(tip.z, tip.x) - angle),
          ),
        );
        return d < best.d ? { c, d } : best;
      },
      { c: HEART_ROOTS[0], d: Infinity },
    ).c;
    const onRoot = [0.82, 0.62, 0.42, 0.24, 0.08].map((t) => {
      const p = root.getPointAt(t);
      return p.setY(p.y + rootRadius(t) * 0.75);
    });
    const start = new THREE.Vector3(at.x, heightAt(at.x, at.z), at.z);
    const first = onRoot[0];
    const mid = start.clone().lerp(first, 0.5);
    mid.y = heightAt(mid.x, mid.z);
    hairBundle([start, mid, ...onRoot], 10, 0.3, rnd, 0, sink, LIFT, true);
    return sinkGeometry(sink);
  }
  let tx = 0;
  let tz = 0;
  if (!home) {
    // Join the nearest tree: every tree is on the web.
    let best = Infinity;
    for (const t of SCATTER.trees) {
      const d = Math.hypot(t.x - at.x, t.z - at.z);
      if (d > 1.5 && d < best) {
        best = d;
        tx = t.x;
        tz = t.z;
      }
    }
  }
  const len = Math.hypot(tx - at.x, tz - at.z);
  const bow = Math.sin(at.x * 1.7 + at.z) * 0.12 * len;
  const sx = -(tz - at.z) / (len || 1);
  const sz = (tx - at.x) / (len || 1);
  const pts = Array.from({ length: 14 }, (_, i) => {
    const t = i / 13;
    const x = at.x + (tx - at.x) * t + sx * Math.sin(t * Math.PI) * bow;
    const z = at.z + (tz - at.z) * t + sz * Math.sin(t * Math.PI) * bow;
    return new THREE.Vector3(x, 0, z);
  });
  // Measured from the mushroom, so light flows from it toward the web.
  hairBundle(pts, 10, 0.6, rnd, 0, sink, LIFT + 0.02);
  return sinkGeometry(sink);
}

export function Mycelium({
  live,
  cast,
  burst,
}: {
  live: React.RefObject<Live>;
  cast: Record<CastId, CastView>;
  /** A mushroom (by its root node) just lit up: its fibre flares for a moment. */
  burst?: { from: string; key: number } | null;
}) {
  const web = net();
  const mats = useMemo(
    () => ({
      lines: fibreMaterial(new THREE.Color("#7fd8b8"), 0.5),
      cords: fibreMaterial(new THREE.Color("#9fe8c8"), 1.1),
    }),
    [],
  );
  const spots = live.current!.spots;
  const fibres = useMemo(
    () =>
      CAST.map((c) => ({
        id: c.id,
        node: c.node,
        geo: castFibre(spots[c.id]),
        mat: fibreMaterial(new THREE.Color(c.look.glow), 1),
      })),
    [spots],
  );
  const flare = useRef<Partial<Record<CastId, number>>>({});
  const shown = useRef<Partial<Record<CastId, number>>>({});
  const web0 = useRef(0);
  useEffect(() => {
    const who = burst && CAST.find((c) => c.node === burst.from);
    if (who) flare.current[who.id] = 1;
  }, [burst]);

  useFrame(({ clock }, dt) => {
    const t = clock.elapsedTime;
    // How connected the grove is: the cast who feel safe, and how awake the Heartwood is.
    const glows = CAST.map((c) => (cast[c.id]?.hidden ? 0 : (cast[c.id]?.glow ?? 0)));
    const avg = glows.reduce((a, b) => a + b, 0) / glows.length;
    const target = Math.min(1, avg * 0.6 + (live.current?.heart ?? 0) * 0.6);
    web0.current = THREE.MathUtils.damp(web0.current, target, 1.2, dt);
    for (const m of Object.values(mats)) {
      m.uniforms.time.value = t;
      m.uniforms.energy.value = web0.current;
    }
    fibres.forEach((f, i) => {
      const fl = (flare.current[f.id] = Math.max(0, (flare.current[f.id] ?? 0) - dt * 0.6));
      const s = (shown.current[f.id] = THREE.MathUtils.damp(
        shown.current[f.id] ?? 0,
        glows[i],
        2,
        dt,
      ));
      f.mat.uniforms.time.value = t;
      f.mat.uniforms.energy.value = Math.min(1.4, s + fl);
      // A mushroom that isn't connected yet shows only the faintest thread.
      f.mat.uniforms.strength.value = 0.35 + s * 0.85 + fl * 0.8;
      // Still hiding: no thread leads to it, so the web never gives a hiding place away.
      f.mat.visible = !cast[f.id]?.hidden;
    });
  });

  return (
    <group>
      <lineSegments geometry={web.lines} material={mats.lines} frustumCulled={false} />
      <lineSegments geometry={web.cords} material={mats.cords} frustumCulled={false} />
      {fibres.map((f) => (
        <lineSegments key={f.id} geometry={f.geo} material={f.mat} frustumCulled={false} />
      ))}
    </group>
  );
}

/**
 * The Mycelia forest: one open map the player walks freely. The Heartwood Glade sits in the
 * middle; four regions lie out along winding paths, each opening as the run reaches it.
 * Pure geometry and data: heights, paths, regions, obstacles. No React, no three.js scene.
 */
import { LEVEL1, LEVEL2, LEVEL3, LEVEL4, LEVEL5 } from "./placements";

export type RegionId = "glade" | "edge" | "whisper" | "pool" | "hollow";

export type Region = {
  id: RegionId;
  name: string;
  x: number;
  z: number;
  r: number;
  /** The run level this region opens at (1 = open from the start). */
  opens: number;
  blurb: string;
};

export const REGIONS: Region[] = [
  {
    id: "glade",
    name: "Heartwood Glade",
    x: 0,
    z: 0,
    r: 15,
    opens: 1,
    blurb: "The great tree sleeps here. The grove meets in council around it.",
  },
  {
    id: "edge",
    name: "Forest Edge",
    x: 0,
    z: 44,
    r: 9,
    opens: 1,
    blurb: "Where the old stones stand. The way you came in.",
  },
  {
    id: "whisper",
    name: "Whispering Roots",
    x: 50,
    z: -8,
    r: 14,
    opens: 2,
    blurb: "A valley of giant roots that carry messages through the forest.",
  },
  {
    id: "pool",
    name: "The Old Pool",
    x: -4,
    z: -54,
    r: 14,
    opens: 3,
    blurb: "Still water, and two root systems knotted around it.",
  },
  {
    id: "hollow",
    name: "Spore Hollow",
    x: -50,
    z: 4,
    r: 14,
    opens: 4,
    blurb: "Where the rot is worst. The trees here are grey.",
  },
];

export const regionById = (id: RegionId) => REGIONS.find((r) => r.id === id)!;

/** The edge of the walkable world. */
export const WORLD_R = 78;

type P = [number, number];

/** A path is a smooth curve through a few points, sampled for drawing and distance checks. */
function curve(points: P[], steps = 40): P[] {
  const out: P[] = [];
  for (let i = 0; i < points.length - 1; i++) {
    const [p0, p1, p2, p3] = [
      points[Math.max(0, i - 1)],
      points[i],
      points[i + 1],
      points[Math.min(points.length - 1, i + 2)],
    ];
    for (let s = 0; s < steps; s++) {
      const t = s / steps;
      const t2 = t * t;
      const t3 = t2 * t;
      const f = (a: number, b: number, c: number, d: number) =>
        0.5 *
        (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
      out.push([f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1])]);
    }
  }
  out.push(points.at(-1)!);
  return out;
}

export const PATHS: { to: RegionId; pts: P[] }[] = [
  {
    to: "edge",
    pts: curve([
      [0, 14],
      [4, 24],
      [-3, 34],
      [0, 40],
    ]),
  },
  {
    to: "whisper",
    pts: curve([
      [14, -3],
      [24, 4],
      [33, -4],
      [40, -6],
    ]),
  },
  {
    to: "pool",
    pts: curve([
      [-2, -14],
      [6, -24],
      [-6, -34],
      [-4, -42],
    ]),
  },
  {
    to: "hollow",
    pts: curve([
      [-14, 2],
      [-24, -6],
      [-31, 6],
      [-38, 4],
    ]),
  },
];

const dist2 = (ax: number, az: number, bx: number, bz: number) => (ax - bx) ** 2 + (az - bz) ** 2;

/** Distance from a point to the nearest path. */
export function pathDistance(x: number, z: number) {
  let best = Infinity;
  for (const p of PATHS)
    for (let i = 0; i < p.pts.length; i += 2) {
      const d = dist2(x, z, p.pts[i][0], p.pts[i][1]);
      if (d < best) best = d;
    }
  return Math.sqrt(best);
}

export function regionAt(x: number, z: number, pad = 0): Region | undefined {
  return REGIONS.find((r) => dist2(x, z, r.x, r.z) < (r.r + pad) ** 2);
}

const smooth = (e0: number, e1: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
};

/** Ground height: rolling hills, flat in the regions and along the paths, rising at the edge. */
export function heightAt(x: number, z: number) {
  const hills =
    2.4 * Math.sin(x * 0.07) * Math.cos(z * 0.06) +
    1.4 * Math.sin(x * 0.13 + 1.7) * Math.sin(z * 0.11 + 0.4) +
    0.6 * Math.sin((x + z) * 0.21);
  let flat = 1;
  for (const r of REGIONS) {
    const d = Math.sqrt(dist2(x, z, r.x, r.z));
    flat = Math.min(flat, smooth(r.r - 2, r.r + 8, d));
  }
  flat = Math.min(flat, smooth(2.5, 9, pathDistance(x, z)));
  const rim = Math.max(0, Math.hypot(x, z) - 62) * 0.35;
  const hollow = regionById("hollow");
  const sink =
    -1.2 * (1 - smooth(hollow.r - 4, hollow.r + 2, Math.sqrt(dist2(x, z, hollow.x, hollow.z))));
  return (hills + 1.2) * flat + rim + sink;
}

/** Solid things the player can't walk through. */
export type Obstacle = { x: number; z: number; r: number };

/** Small seeded random, so the forest is the same on every visit. */
export function mulberry(seed: number) {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Spots to keep free of undergrowth: Level 4's clues, and every level's cast. */
const KEEP_CLEAR: [number, number, number][] = [
  ...LEVEL4.clues.map((c) => [c.x, c.z, 2.6] as [number, number, number]),
  ...LEVEL1.hideSpots.map((h) => [h.x, h.z, 2.2] as [number, number, number]),
  ...[LEVEL1, LEVEL2, LEVEL3, LEVEL4, LEVEL5].flatMap((l) =>
    Object.values(l.spots).map((s) => [s.x, s.z, 1.6] as [number, number, number]),
  ),
];

export type Prop = { x: number; z: number; s: number; rot: number; kind: number };

/** Where every tree, rock, log, flower and giant mushroom stands. Same every time. */
export function scatter() {
  const rnd = mulberry(11);
  const trees: Prop[] = [];
  const rocks: Prop[] = [];
  const logs: Prop[] = [];
  const flowers: Prop[] = [];
  const shrooms: Prop[] = [];
  const ferns: Prop[] = [];
  const clear = (x: number, z: number, pathPad: number, regionPad: number) =>
    Math.hypot(x, z) < WORLD_R + 4 && pathDistance(x, z) > pathPad && !regionAt(x, z, regionPad);
  for (let i = 0; trees.length < 620 && i < 12000; i++) {
    const a = rnd() * Math.PI * 2;
    const d = 12 + Math.sqrt(rnd()) * 74;
    const x = Math.cos(a) * d;
    const z = Math.sin(a) * d;
    // Trees keep back from the paths, so the camera behind you has room.
    if (!clear(x, z, 5.5, 2)) continue;
    if (trees.some((t) => dist2(t.x, t.z, x, z) < 7)) continue;
    trees.push({
      x,
      z,
      s: 0.8 + rnd() * 0.9,
      rot: rnd() * 6.3,
      kind: regionAt(x, z, 14)?.id === "hollow" ? 1 : 0,
    });
  }
  for (let i = 0; rocks.length < 110 && i < 3000; i++) {
    const x = (rnd() - 0.5) * 150;
    const z = (rnd() - 0.5) * 150;
    if (!clear(x, z, 3, 1)) continue;
    rocks.push({ x, z, s: 0.4 + rnd() * 1.1, rot: rnd() * 6.3, kind: 0 });
  }
  for (let i = 0; logs.length < 26 && i < 2000; i++) {
    const x = (rnd() - 0.5) * 140;
    const z = (rnd() - 0.5) * 140;
    if (!clear(x, z, 3.5, 2)) continue;
    logs.push({ x, z, s: 1 + rnd() * 0.8, rot: rnd() * 6.3, kind: 0 });
  }
  for (let i = 0; flowers.length < 700 && i < 8000; i++) {
    const x = (rnd() - 0.5) * 150;
    const z = (rnd() - 0.5) * 150;
    if (Math.hypot(x, z) > WORLD_R) continue;
    if (regionAt(x, z)?.id === "glade" && Math.hypot(x, z) < 9) continue;
    if (Math.hypot(x - regionById("pool").x, z - regionById("pool").z) < 6) continue;
    flowers.push({ x, z, s: 0.5 + rnd() * 0.8, rot: 0, kind: Math.floor(rnd() * 3) });
  }
  for (let i = 0; shrooms.length < 46 && i < 3000; i++) {
    const x = (rnd() - 0.5) * 150;
    const z = (rnd() - 0.5) * 150;
    if (!clear(x, z, 4, 2)) continue;
    if (trees.some((t) => dist2(t.x, t.z, x, z) < 6)) continue;
    shrooms.push({ x, z, s: 1.4 + rnd() * 2.2, rot: rnd() * 6.3, kind: Math.floor(rnd() * 3) });
  }
  for (let i = 0; ferns.length < 1800 && i < 9000; i++) {
    const x = (rnd() - 0.5) * 156;
    const z = (rnd() - 0.5) * 156;
    if (Math.hypot(x, z) > WORLD_R + 2 || pathDistance(x, z) < 1.8) continue;
    if (regionAt(x, z)?.id === "glade" && Math.hypot(x, z) < 11) continue;
    // Not in the Old Pool's water.
    const pool = regionById("pool");
    if (Math.hypot(x - pool.x, z - pool.z) < 6.5) continue;
    // Not over the things you're meant to find, or where the cast stand in any level.
    if (KEEP_CLEAR.some(([cx, cz, r]) => Math.hypot(x - cx, z - cz) < r)) continue;
    ferns.push({ x, z, s: 0.5 + rnd() * 0.9, rot: rnd() * 6.3, kind: Math.floor(rnd() * 3) });
  }
  // Undergrowth from its own seed, so adding it never moves anything above.
  const rnd2 = mulberry(23);
  const pool = regionById("pool");
  const open = (x: number, z: number, pathPad: number, gladePad: number) =>
    Math.hypot(x, z) < WORLD_R + 2 &&
    pathDistance(x, z) > pathPad &&
    !(regionAt(x, z)?.id === "glade" && Math.hypot(x, z) < gladePad) &&
    Math.hypot(x - pool.x, z - pool.z) > 6.5 &&
    !KEEP_CLEAR.some(([cx, cz, r]) => Math.hypot(x - cx, z - cz) < r + 0.6);
  const bushes: Prop[] = [];
  for (let i = 0; bushes.length < 520 && i < 9000; i++) {
    const x = (rnd2() - 0.5) * 156;
    const z = (rnd2() - 0.5) * 156;
    if (!open(x, z, 2.6, 12)) continue;
    bushes.push({ x, z, s: 0.6 + rnd2() * 0.9, rot: rnd2() * 6.3, kind: Math.floor(rnd2() * 4) });
  }
  const grass: Prop[] = [];
  for (let i = 0; grass.length < 2600 && i < 12000; i++) {
    const x = (rnd2() - 0.5) * 156;
    const z = (rnd2() - 0.5) * 156;
    if (!open(x, z, 1.2, 0)) continue;
    grass.push({ x, z, s: 0.6 + rnd2() * 0.8, rot: rnd2() * 6.3, kind: Math.floor(rnd2() * 3) });
  }
  // Small glowing mushroom clusters, mostly at the feet of trees.
  const glowCaps: Prop[] = [];
  for (let i = 0; glowCaps.length < 320 && i < 6000; i++) {
    const t = trees[Math.floor(rnd2() * trees.length)];
    const a = rnd2() * Math.PI * 2;
    const d = 0.9 + rnd2() * 1.4;
    const x = t.x + Math.cos(a) * d;
    const z = t.z + Math.sin(a) * d;
    if (!open(x, z, 1.4, 0)) continue;
    glowCaps.push({ x, z, s: 0.7 + rnd2() * 0.7, rot: rnd2() * 6.3, kind: Math.floor(rnd2() * 3) });
  }
  const obstacles: Obstacle[] = [
    { x: 0, z: 0, r: 1.7 },
    ...trees.map((t) => ({ x: t.x, z: t.z, r: 0.55 * t.s })),
    ...rocks.filter((r) => r.s > 0.8).map((r) => ({ x: r.x, z: r.z, r: 0.75 * r.s })),
    ...shrooms.map((m) => ({ x: m.x, z: m.z, r: 0.35 * m.s })),
  ];
  return { trees, rocks, logs, flowers, shrooms, ferns, bushes, grass, glowCaps, obstacles };
}

export const SCATTER = scatter();

/**
 * Moves from (x, z) by (dx, dz), sliding round obstacles, staying inside the world and out of
 * regions that aren't open yet. Returns the new position.
 */
export function walk(
  x: number,
  z: number,
  dx: number,
  dz: number,
  opened: number,
  extra: Obstacle[] = [],
): [number, number] {
  let nx = x + dx;
  let nz = z + dz;
  for (const o of [...SCATTER.obstacles, ...extra]) {
    const ox = nx - o.x;
    const oz = nz - o.z;
    const min = o.r + 0.45;
    const d2 = ox * ox + oz * oz;
    if (d2 < min * min && d2 > 1e-6) {
      const d = Math.sqrt(d2);
      nx = o.x + (ox / d) * min;
      nz = o.z + (oz / d) * min;
    }
  }
  const d = Math.hypot(nx, nz);
  if (d > WORLD_R) {
    nx = (nx / d) * WORLD_R;
    nz = (nz / d) * WORLD_R;
  }
  for (const r of REGIONS) {
    if (r.opens <= opened) continue;
    const ox = nx - r.x;
    const oz = nz - r.z;
    const rr = r.r + 1.5;
    const dd = Math.hypot(ox, oz);
    if (dd < rr && dd > 1e-6) {
      nx = r.x + (ox / dd) * rr;
      nz = r.z + (oz / dd) * rr;
    }
  }
  return [nx, nz];
}

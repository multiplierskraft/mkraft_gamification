import * as THREE from "three";

/** The grove's root network: the places you can stand, and the roots between them. */
export type GroveNode = { id: string; x: number; z: number };

export const NODES: GroveNode[] = [
  { id: "heart", x: 0, z: 0 },
  { id: "w", x: -6, z: 1.6 },
  { id: "sw", x: -3.6, z: 4.6 },
  { id: "s", x: 0, z: 5.8 },
  { id: "se", x: 3.6, z: 4.6 },
  { id: "e", x: 6, z: 1.6 },
  { id: "nw", x: -5.2, z: -3 },
  { id: "ne", x: 5.2, z: -3 },
  { id: "nnw", x: -2.2, z: -5.6 },
  { id: "nne", x: 2.2, z: -5.6 },
];

export const EDGES: [string, string][] = [
  ["w", "sw"],
  ["sw", "s"],
  ["s", "se"],
  ["se", "e"],
  ["w", "nw"],
  ["e", "ne"],
  ["nw", "nnw"],
  ["nnw", "nne"],
  ["nne", "ne"],
  ["sw", "heart"],
  ["se", "heart"],
  ["s", "heart"],
  ["nw", "heart"],
  ["ne", "heart"],
];

export const nodeById = (id: string) => NODES.find((n) => n.id === id)!;

const key = (a: string, b: string) => (a < b ? `${a}|${b}` : `${b}|${a}`);

/** A gently curved root between two places, lying on the forest floor. */
const CURVES = new Map<string, THREE.QuadraticBezierCurve3>();
export function curveFor(a: string, b: string) {
  const k = key(a, b);
  let c = CURVES.get(k);
  if (!c) {
    const [p, q] = k.split("|").map(nodeById);
    const mid = new THREE.Vector3((p.x + q.x) / 2, 0.04, (p.z + q.z) / 2);
    // Bow each root sideways a little, the same way every time, so the network looks grown.
    const side = new THREE.Vector3(-(q.z - p.z), 0, q.x - p.x).normalize();
    const bow = ((k.length * 7) % 5) / 10 - 0.2;
    mid.addScaledVector(side, bow * 1.6);
    c = new THREE.QuadraticBezierCurve3(
      new THREE.Vector3(p.x, 0.04, p.z),
      mid,
      new THREE.Vector3(q.x, 0.04, q.z),
    );
    CURVES.set(k, c);
  }
  return c;
}

/** A point along the root from a to b, whichever way round the curve was stored. */
export function pointOnRoot(a: string, b: string, t: number, out = new THREE.Vector3()) {
  const forward = a < b;
  return curveFor(a, b).getPoint(forward ? t : 1 - t, out);
}

export function rootLength(a: string, b: string) {
  return curveFor(a, b).getLength();
}

/** Shortest hop path between two places (every root counts as one step). */
export function pathBetween(from: string, to: string): string[] {
  if (from === to) return [from];
  const prev = new Map<string, string>([[from, from]]);
  const queue = [from];
  while (queue.length) {
    const cur = queue.shift()!;
    for (const [a, b] of EDGES) {
      const next = a === cur ? b : b === cur ? a : null;
      if (!next || prev.has(next)) continue;
      prev.set(next, cur);
      if (next === to) {
        const path = [to];
        let step = to;
        while (step !== from) {
          step = prev.get(step)!;
          path.unshift(step);
        }
        return path;
      }
      queue.push(next);
    }
  }
  return [from];
}

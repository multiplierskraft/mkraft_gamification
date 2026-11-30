import * as THREE from "three";

import { nodeById } from "./graph";
import type { CastId } from "./level1";
import type { MushroomLook } from "./Mushroom";
import { C } from "./palette";

/** The five mushrooms of the grove: where each stands and how it looks. */
export type CastMember = { id: CastId; node: string; look: MushroomLook };

export const CAST: CastMember[] = [
  {
    id: "morel",
    node: "w",
    look: {
      cap: "#7a5fae",
      glow: C.violet,
      stem: "#e4d9f0",
      capR: 0.52,
      capH: 0.44,
      stemH: 0.55,
      spots: true,
      shape: "dome",
    },
  },
  {
    id: "inkcap",
    node: "nw",
    look: {
      cap: "#8f93a3",
      glow: "#7fd1c7",
      stem: "#dfe8e6",
      capR: 0.4,
      capH: 0.72,
      stemH: 0.72,
      shape: "bell",
    },
  },
  {
    id: "puffball",
    node: "e",
    look: {
      cap: "#e9dcc0",
      glow: C.amber,
      stem: "#e9dcc0",
      capR: 0.55,
      capH: 0.55,
      stemH: 0.25,
      spots: true,
      shape: "ball",
    },
  },
  {
    id: "chanterelle",
    node: "nnw",
    look: {
      cap: "#e0913a",
      glow: C.amber,
      stem: "#f0c27e",
      capR: 0.6,
      capH: 0.34,
      stemH: 0.6,
      shape: "funnel",
    },
  },
  {
    id: "bracket",
    node: "nne",
    look: {
      cap: "#8a5a3a",
      glow: C.coral,
      stem: "#d6a07e",
      capR: 0.66,
      capH: 0.3,
      stemH: 0.5,
      shape: "shelf",
    },
  },
];

export const castOf = (id: CastId) => CAST.find((c) => c.id === id)!;

/**
 * Where a cast member stands: beside its spot on the root (not behind it), so it never hides
 * the player from a camera that looks in from outside the grove.
 */
export function standPoint(node: string) {
  const n = nodeById(node);
  const len = Math.hypot(n.x, n.z) || 1;
  return new THREE.Vector3(n.x + (-n.z / len) * 1.1, 0, n.z + (n.x / len) * 1.1);
}

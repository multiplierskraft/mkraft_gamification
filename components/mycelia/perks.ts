/**
 * Hidden finds at the forest's edge, for players who wander off the paths. Each one helps a
 * little and is found once per run. The data lives in the shared engine (engine/grove/perks.ts);
 * this file places them in the world and holds the run's "what have I found" context.
 */
import { createContext, useContext } from "react";

import { PERK_LIST, type Perk } from "@/engine/grove/perks";

import { REGIONS, SCATTER, WORLD_R, mulberry } from "./map";

export * from "@/engine/grove/perks";

/**
 * Around the forest's edge, clear of every region and of the tree trunks. Each find keeps its
 * place on the shared object, so words loaded from the database later still show.
 */
function place(): Perk[] {
  const rnd = mulberry(77);
  const at = (p: (typeof PERK_LIST)[number], x: number, z: number) => Object.assign(p, { x, z }) as Perk;
  return PERK_LIST.map((p, i) => {
    let a = (i / PERK_LIST.length) * Math.PI * 2 + 0.35;
    let d = WORLD_R - 6 - rnd() * 4;
    for (let tries = 0; tries < 80; tries++) {
      const x = Math.cos(a) * d;
      const z = Math.sin(a) * d;
      const inRegion = REGIONS.some((r) => Math.hypot(x - r.x, z - r.z) < r.r + 5);
      const inTree = SCATTER.trees.some((t) => Math.hypot(x - t.x, z - t.z) < 1.2 + 0.6 * t.s);
      if (!inRegion && !inTree) return at(p, x, z);
      a += 0.03;
      d -= 0.15;
    }
    return at(p, Math.cos(a) * d, Math.sin(a) * d);
  });
}

export const PERKS = place();

export const perkById = (id: string) => PERKS.find((p) => p.id === id);

/** What this run has found, and how to collect something new. */
export const PerkContext = createContext<{ found: string[]; collect: (id: string) => void }>({
  found: [],
  collect: () => {},
});

export const usePerks = () => useContext(PerkContext);

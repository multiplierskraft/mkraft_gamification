/**
 * The worlds this engine can run. The original Aarohan app had three content packs on one engine:
 * Workplace ("The Aurevia Launch"), Expedition ("The Summit Window", at /summit) and Space
 * ("Orbital Horizon", at /orbit). The Workplace pack has not moved across; it plugs in here (and in
 * WorldScene) when it does.
 */
import type { WorldId } from "@/engine/summit/types";
import type { World } from "@/engine/summit/world";

import { EXPEDITION } from "./expedition";
import { SPACE } from "./space";

export const WORLDS: Partial<Record<WorldId, World>> = {
  expedition: EXPEDITION,
  space: SPACE,
};

export const WORLD_LIST: World[] = [EXPEDITION, SPACE];

export function getWorld(id: WorldId | undefined): World {
  return WORLDS[id ?? "expedition"] ?? EXPEDITION;
}

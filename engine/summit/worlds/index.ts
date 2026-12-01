/**
 * The worlds this engine can run. The original Aarohan app had three content packs on one engine:
 * Workplace ("The Aurevia Launch"), Expedition ("The Summit Window") and Space. Only the
 * Expedition has moved across; the others plug in here (and in WorldScene) when they do.
 */
import type { WorldId } from "@/engine/summit/types";
import type { World } from "@/engine/summit/world";

import { EXPEDITION } from "./expedition";

export const WORLDS: Partial<Record<WorldId, World>> = {
  expedition: EXPEDITION,
};

export const WORLD_LIST: World[] = [EXPEDITION];

export function getWorld(id: WorldId | undefined): World {
  return WORLDS[id ?? "expedition"] ?? EXPEDITION;
}

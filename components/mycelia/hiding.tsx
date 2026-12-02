/**
 * Hide and seek, for every level. In Level 1 the quiet ones hide behind cover out in the forest
 * (Level1Scene does its own finding, with Listen). In Levels 2–5 the mushrooms a level needs
 * are hidden at their posts: not drawn, not on the map, until you walk within
 * `T.hideFindRadius`. Spores drift over a hiding place once you're near, and the brief says
 * where each one is, so they're easy to find.
 *
 * When the clock gets low (`T.hintBelowSeconds`), the compass points to the nearest one still
 * hiding, in every level.
 *
 * Finds in Levels 2–5 stay in the browser: the server's replay doesn't check them.
 */
import { Sparkles } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useEffect, useRef, useState } from "react";
import * as THREE from "three";

import { T } from "@/engine/grove/tuning";

import type { Live } from "./GroveWorld";
import { castRules, type CastId } from "./level1";
import { heightAt } from "./map";

type Spot = { x: number; z: number };
type Spots = Partial<Record<CastId, Spot>>;
type Goal = { x: number; z: number; label: string };

/**
 * Low on time with someone still hiding: the compass points to the nearest one, and the hint
 * says where it is. Returns the compass goal (null while there's time, or nobody is hiding).
 */
export function useLowTimeGuide({
  unfound,
  spots,
  posts,
  left,
  on,
  player,
  setHint,
  want,
  lead = "",
}: {
  unfound: CastId[];
  spots: Spots;
  posts?: Partial<Record<CastId, string>>;
  /** Time left on the level clock, ms; null with no clock. */
  left: number | null;
  /** The level is being played (not in a brief, a conversation or the end). */
  on: boolean;
  player: React.RefObject<Spot>;
  setHint: (text: string | null) => void;
  /** The one the level needs next, if any: guided to first while it's still hiding. */
  want?: CastId | null;
  /** Said before the guide's words (e.g. "You found Morel."), so a find isn't talked over. */
  lead?: string;
}): Goal | null {
  const low = on && left !== null && T.hintBelowSeconds > 0 && left <= T.hintBelowSeconds * 1000;
  const p = player.current;
  const id =
    low && want && unfound.includes(want) && spots[want]
      ? want
      : low && p
      ? [...unfound]
          .filter((x) => spots[x])
          .sort(
            (a, b) =>
              Math.hypot(spots[a]!.x - p.x, spots[a]!.z - p.z) - Math.hypot(spots[b]!.x - p.x, spots[b]!.z - p.z),
          )[0]
      : undefined;
  // Say it once each time the guide turns to a new mushroom.
  const said = useRef<CastId | null>(null);
  useEffect(() => {
    if (!id || said.current === id) return;
    said.current = id;
    const name = castRules(id).name;
    const where = posts?.[id] ? ` ${posts[id]}` : "";
    setHint(`${lead ? `${lead} ` : ""}Time is running out, and ${name} is still hiding.${where} Follow the compass.`);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, posts, setHint]);
  if (!id) return null;
  return { ...spots[id]!, label: `${castRules(id).name} is hiding here` };
}

/** Levels 2–5: who is still hidden, finding them by walking close, and the low-time guide. */
export function useHiding({
  ids,
  spots,
  posts,
  left,
  on,
  setHint,
  want,
}: {
  /** The mushrooms that start hidden this level. */
  ids: CastId[];
  spots: Spots;
  posts?: Partial<Record<CastId, string>>;
  left: number | null;
  /** Finding is on (the level is being played). */
  on: boolean;
  setHint: (text: string | null) => void;
  /** The one the level needs next (for the guide and the rough compass). */
  want?: CastId | null;
}) {
  const [found, setFound] = useState<Set<CastId>>(() => new Set());
  const foundRef = useRef(found);
  foundRef.current = found;
  const player = useRef<Spot>({ x: 0, z: 0 });
  const [lastFound, setLastFound] = useState<CastId | null>(null);
  const unfound = ids.filter((id) => !found.has(id));
  const hidden = (id: CastId) => ids.includes(id) && !found.has(id);

  /** For GroveWorld's onTick: where you are, and anyone you've just walked up to. */
  const tick = (l: Live) => {
    player.current = { x: l.player.x, z: l.player.z };
    if (!on) return;
    for (const id of ids) {
      if (foundRef.current.has(id)) continue;
      const sp = l.spots[id];
      if (sp && Math.hypot(l.player.x - sp.x, l.player.z - sp.z) < T.hideFindRadius) {
        foundRef.current = new Set(foundRef.current).add(id);
        setFound(foundRef.current);
        setLastFound(id);
        setHint(`You found ${castRules(id).name}.`);
      }
    }
  };

  // Once, as play begins: how finding works in this level.
  const told = useRef(false);
  useEffect(() => {
    if (!on || told.current || !ids.length) return;
    told.current = true;
    setHint("The mushrooms are hiding at their posts. Head that way: spores rise where one hides, and walking up close finds it.");
  }, [on, ids.length, setHint]);

  const lead = lastFound ? `You found ${castRules(lastFound).name}.` : "";
  const guide = useLowTimeGuide({ unfound, spots, posts, left, on, player, setHint, want, lead });
  /**
   * Where the compass may point for a mushroom: exactly once it's found; while it hides, only
   * to the area around it (a few steps off), unless time is short and the guide takes over.
   */
  const near = (id: CastId, label: string): Goal | null => {
    const sp = spots[id];
    if (!sp) return null;
    if (!hidden(id)) return { ...sp, label };
    if (guide) return guide;
    return { x: sp.x + ROUGH[0], z: sp.z + ROUGH[1], label: `${castRules(id).name} is hiding somewhere near here` };
  };
  return { found, unfound, hidden, tick, guide, player, near };
}

/** How far off the rough compass points: close enough to see the spores, not to find it. */
const ROUGH: [number, number] = [5.5, -4.5];

/** Spores over each hiding place, seen once you're within this many units. */
export const RUSTLE_NEAR = 15;

/** Spores drifting up where a mushroom is hiding: only once you're close enough. */
export function Rustle({
  at,
  player,
  near = RUSTLE_NEAR,
}: {
  at: Spot;
  player: React.RefObject<Spot>;
  near?: number;
}) {
  const group = useRef<THREE.Group>(null);
  useFrame(() => {
    const p = player.current;
    if (group.current && p) group.current.visible = Math.hypot(p.x - at.x, p.z - at.z) < near;
  });
  return (
    <group ref={group} visible={false}>
      <Sparkles
        count={10}
        scale={[1.8, 1.6, 1.8]}
        position={[at.x, heightAt(at.x, at.z) + 0.8, at.z]}
        size={3}
        speed={0.5}
        color="#bfeec4"
        opacity={0.7}
      />
    </group>
  );
}

/** Spores over everyone still hiding. */
export function Rustles({ unfound, spots, player }: { unfound: CastId[]; spots: Spots; player: React.RefObject<Spot> }) {
  return (
    <>
      {unfound.map((id) => (spots[id] ? <Rustle key={id} at={spots[id]!} player={player} /> : null))}
    </>
  );
}

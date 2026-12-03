/**
 * What the browser and the server share for server-held mission runs: which world each game
 * plays, which actions travel to the server, how they're cleaned, and a checksum of the parts
 * of the state that matter, so the two copies can be compared cheaply. Pure.
 */
import type { GameAction } from "@/engine/summit/engine";
import type { GameState, WorldId } from "@/engine/summit/types";

/** Platform game id → engine world. */
export const MISSION_GAMES = { summit: "expedition", orbit: "space" } as const satisfies Record<
  string,
  WorldId
>;
export type MissionGame = keyof typeof MISSION_GAMES;

export const isMissionGame = (g: unknown): g is MissionGame =>
  typeof g === "string" && Object.hasOwn(MISSION_GAMES, g);

export const gameOfWorld = (w: WorldId): MissionGame | null =>
  (Object.entries(MISSION_GAMES).find(([, v]) => v === w)?.[0] as MissionGame) ?? null;

/** Actions that only change the screen locally, or that the server makes itself. */
const LOCAL_ONLY = new Set<GameAction["type"]>(["LOAD", "NEW_GAME", "CLEAR_DELTAS"]);
export const isSynced = (a: GameAction) => !LOCAL_ONLY.has(a.type);

/**
 * The action as it travels: a MEETING_TURN carries only the recorded talk turn and the move id
 * (the server fills in the tags and the move's effects), and runs of TICKs become one.
 */
export type WireAction = Record<string, unknown> & { type: string };

export function toWire(a: GameAction): WireAction {
  if (a.type === "MEETING_TURN")
    return { type: a.type, char: a.char, talkTurnId: a.talkTurnId, approachId: a.approach?.id };
  return a as WireAction;
}

/** Merges neighbouring TICKs so a minute of play is one action, not sixty. */
export function compact(actions: WireAction[]): WireAction[] {
  const out: WireAction[] = [];
  for (const a of actions) {
    const last = out[out.length - 1];
    if (a.type === "TICK" && last?.type === "TICK")
      out[out.length - 1] = { type: "TICK", ms: Number(last.ms) + Number(a.ms) };
    else out.push(a);
  }
  return out;
}

const fnv = (text: string) => {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
  return (h >>> 0).toString(36);
};

/**
 * A short fingerprint of what the rules decided (not of timers, toasts or text): if the
 * browser's and the server's differ, the browser takes the server's state.
 */
export function checksum(s: GameState): string {
  const chars = Object.keys(s.chars)
    .sort()
    .map((k) => [k, s.chars[k].relationship, s.chars[k].stress, s.chars[k].meetings]);
  return fnv(
    JSON.stringify([
      s.phase,
      s.chapter,
      s.roundInChapter,
      s.totalRounds,
      s.tokens,
      s.rng,
      s.metrics,
      chars,
      s.camp,
      [...s.flags].sort(),
      s.played,
      s.hand,
      s.outcome,
      s.ids ?? 0,
    ]),
  );
}

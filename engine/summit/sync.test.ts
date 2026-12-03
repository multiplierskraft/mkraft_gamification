import { describe, expect, it } from "vitest";

import { nextAction } from "@/engine/summit/autoplay";
import { newGame, reducer, type GameAction } from "@/engine/summit/engine";
import { checksum, compact, toWire } from "@/engine/summit/sync";
import type { GameState, WorldId } from "@/engine/summit/types";

function play(world: WorldId, seed: number, pick: number) {
  let s: GameState = { ...newGame(seed, world, 1_000), phase: "briefing" };
  const actions: GameAction[] = [];
  for (let i = 0; i < 2_000 && s.phase !== "debrief"; i++) {
    const a = nextAction(s, pick + i);
    if (!a) break;
    // A second of thinking between moves: the browser sends one TICK per second.
    actions.push(a, { type: "TICK", ms: 500 }, { type: "TICK", ms: 500 });
    s = reducer(reducer(reducer(s, a), { type: "TICK", ms: 500 }), { type: "TICK", ms: 500 });
  }
  return { s, actions };
}

describe.each(["expedition", "space"] as const)("mission engine: %s", (world) => {
  it("plays a whole run to the debrief", () => {
    const { s } = play(world, 42, 0);
    expect(s.phase).toBe("debrief");
    expect(s.outcome).not.toBeNull();
  });

  it("replays the same actions to the same state", () => {
    for (const pick of [0, 1, 3]) {
      const { s, actions } = play(world, 7 + pick, pick);
      let r: GameState = { ...newGame(7 + pick, world, 1_000), phase: "briefing" };
      for (const a of actions) r = reducer(r, a);
      expect(JSON.stringify(r)).toBe(JSON.stringify(s));
      expect(checksum(r)).toBe(checksum(s));
    }
  });

  it("compacts ticks without changing the result", () => {
    const { s, actions } = play(world, 11, 2);
    const wire = compact(actions.map(toWire));
    expect(wire.length).toBeLessThan(actions.length);
    let r: GameState = { ...newGame(11, world, 1_000), phase: "briefing" };
    for (const a of wire) r = reducer(r, a as GameAction);
    expect(checksum(r)).toBe(checksum(s));
    expect(r.activeMs).toBe(s.activeMs);
  });
});

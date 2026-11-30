/**
 * The Gloom's live store, which the level, the 3D world and the top bar all read. Its rules and
 * content live in the shared engine (engine/grove/gloom.ts).
 */
import { T } from "@/engine/grove/tuning";
import {
  DISASTER_NAME,
  GLOOM,
  heartOf,
  type GloomState,
} from "@/engine/grove/gloom";
import type { LevelOutcome } from "@/engine/grove/run";

export * from "@/engine/grove/gloom";

let state: GloomState = {
  level: 0,
  gloom: 0,
  pending: false,
  disaster: null,
  disasters: 0,
  message: null,
};
const listeners = new Set<() => void>();
const set = (next: Partial<GloomState>) => {
  state = { ...state, ...next };
  listeners.forEach((l) => l());
};
const say = (text: string, tone: "bad" | "good") => ({ key: Date.now(), text, tone });

export const gloom = {
  get: () => state,
  subscribe: (l: () => void) => {
    listeners.add(l);
    return () => void listeners.delete(l);
  },
  /** A level begins (or 0: back between levels). */
  reset: (level: number) =>
    set({ level, gloom: 0, pending: false, disaster: null, disasters: 0, message: null }),
  /** A choice was made: bad feeds the Gloom, good shrinks it. */
  choice: (tone: "good" | "bad" | "neutral") => {
    if (!state.level || tone === "neutral") return;
    const g = GLOOM[state.level];
    if (tone === "bad") {
      const n = state.gloom + 1;
      const strike = n >= T.disasterAt && !state.disaster && !state.pending;
      return set({
        gloom: n,
        pending: strike || state.pending,
        message: strike ? null : say(g.grows, "bad"),
      });
    }
    const n = Math.max(0, state.gloom - 1);
    if (n === 0 && (state.disaster || state.pending))
      return set({ gloom: 0, pending: false, disaster: null, message: say(g.cleared, "good") });
    set({ gloom: n });
  },
  /** The world found a spot in your path: the disaster lands there. */
  strike: (x: number, z: number) => {
    if (!state.pending) return;
    const kind = GLOOM[state.level].disaster;
    set({
      pending: false,
      disaster: { kind, x, z, r: kind === "fire" ? 1.8 : 2.3, born: performance.now() },
      disasters: state.disasters + 1,
      message: say(
        `${DISASTER_NAME[kind]}! ${GLOOM[state.level].creature} blocked your path, and the Heartwood is losing health. Good choices will clear it.`,
        "bad",
      ),
    });
  },
};

/** The level's outcome, with what it did to the Heartwood. */
export const withHeart = (o: LevelOutcome): LevelOutcome => heartOf(o, state);

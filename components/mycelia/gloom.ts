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

/** The Gloom in the browser: the engine's state, plus the moment it blasted you out (if it did). */
export type LiveGloom = GloomState & {
  blasted: number | null;
  /** The player has read why they were blasted out: the level ends now, as it stands. */
  blastDone: boolean;
  /** What each poor choice since the Gloom was last at zero was told: why you were blasted out. */
  fed: string[];
  /** When the last poor choice was made (performance.now()), for the flash of rot it leaves. */
  lastBad: number | null;
};

let state: LiveGloom = {
  level: 0,
  gloom: 0,
  pending: false,
  disaster: null,
  disasters: 0,
  message: null,
  blasted: null,
  blastDone: false,
  fed: [],
  bad: 0,
  good: 0,
  lastBad: null,
};
const listeners = new Set<() => void>();
const set = (next: Partial<LiveGloom>) => {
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
  /**
   * A level begins (or 0: back between levels). `carried`: creatures still following you from
   * the last level; they circle you from the start.
   */
  reset: (level: number, carried = 0) =>
    set({
      level,
      gloom: Math.max(0, Math.min(T.gloomCarryMax, carried)),
      pending: false,
      disaster: null,
      disasters: 0,
      message:
        level && carried > 0
          ? say(
              `${carried === 1 ? "A creature" : `${carried} creatures`} of the Gloom followed you here from the last level. Good choices will drive ${carried === 1 ? "it" : "them"} off.`,
              "bad",
            )
          : null,
      blasted: null,
      blastDone: false,
      fed: [],
      bad: 0,
      good: 0,
      lastBad: null,
    }),

  /**
   * A choice was made: bad feeds the Gloom, good shrinks it. With `T.blastAt` creatures already
   * circling, one more poor choice blasts you out: the level starts again.
   */
  choice: (tone: "good" | "bad" | "neutral", why?: string) => {
    if (!state.level || tone === "neutral" || state.blasted) return;
    const g = GLOOM[state.level];
    if (tone === "bad") set({ bad: (state.bad ?? 0) + 1, lastBad: performance.now() });
    else set({ good: (state.good ?? 0) + 1 });
    if (tone === "bad") {
      const fed = why ? [...state.fed, why].slice(-6) : state.fed;
      if (T.blastAt > 0 && state.gloom >= T.blastAt)
        return set({
          fed,
          blasted: performance.now(),
          message: say(
            `${g.creature} blasted you out of the level! Too many poor choices piled up. The level is over.`,
            "bad",
          ),
        });
      const n = state.gloom + 1;
      const strike = n >= T.disasterAt && !state.disaster && !state.pending;
      // At the limit: a clear warning, whatever else is happening.
      const warn =
        T.blastAt > 0 && n === T.blastAt
          ? say(
              `The Gloom is at its limit. One more poor choice and ${g.creature.toLowerCase()} will blast you out of the level. Make a good choice to push it back.`,
              "bad",
            )
          : null;
      return set({
        fed,
        gloom: n,
        pending: strike || state.pending,
        message: warn ?? (strike ? null : say(g.grows, "bad")),
      });
    }
    const n = Math.max(0, state.gloom - 1);
    // A good choice drives one away; with none left, the slate is clean.
    const fed = n === 0 ? [] : state.fed.slice(1);
    if (n === 0 && (state.disaster || state.pending))
      return set({ fed, gloom: 0, pending: false, disaster: null, message: say(g.cleared, "good") });
    set({ fed, gloom: n });
  },
  /** The level is over: its last word moves onto the end card, so the toast goes. */
  hush: () => set({ message: null }),
  /** After the blast: end the level where it stands. */
  endAfterBlast: () => set({ blastDone: true }),
  /** The world found a spot in your path: the disaster lands there. */
  strike: (x: number, z: number) => {
    if (!state.pending) return;
    const kind = GLOOM[state.level].disaster;
    set({
      pending: false,
      disaster: { kind, x, z, r: kind === "fire" ? 1.8 : 2.3, born: performance.now() },
      disasters: state.disasters + 1,
      message: say(
        `${DISASTER_NAME[kind]}! ${GLOOM[state.level].creature} blocked your path, and the Heartwood is losing health. Good choices will clear it.${
          T.blastAt > 0 && state.gloom >= T.blastAt ? " One more poor choice and you'll be blasted out of the level." : ""
        }`,
        "bad",
      ),
    });
  },
};

/** The level's outcome, with what it did to the Heartwood. */
export const withHeart = (o: LevelOutcome): LevelOutcome => heartOf(o, state);

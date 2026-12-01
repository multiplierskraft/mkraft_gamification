import { useEffect, useRef, useState, useSyncExternalStore, type ComponentProps } from "react";

import { cue } from "./audio";

import { CAST, type CastMember } from "./cast";
import type { CastView } from "./GroveWorld";
import { gloom, healthLost } from "./gloom";
import type { CastId } from "./level1";
import type { Run } from "./run";
import { pauseStore, pollControl, record, recording } from "./sync";
import { EndBanner, LevelResults, SporeLogModal } from "./ui";

/**
 * What every Mycelia level shares around its own rules: the level clock, the end sequence
 * (the Heartwood wakes, then the results, then the Spore Log) and a console hook for testers.
 * A level supplies its reducer, its panels and its words; this supplies the rest.
 */

/** After play: the camera turns to the Heartwood, then the results, then the Spore Log. */
export type LevelScreen = "play" | "waking" | "results" | "log";

/** How long the Heartwood wakes before the results appear. */
const WAKE_MS = 4200;

type Feed = { key: number; tone: "good" | "bad" | "neutral" } | null;

export function useLevel<S extends { phase: string; feed?: Feed }, A>({
  state,
  dispatch,
  run,
  tick,
  extend,
  wakeMs = WAKE_MS,
}: {
  state: S;
  dispatch: (a: A) => void;
  run: Run;
  /** The level clock: called every 250 ms while the level is in its "play" phase. */
  tick?: (dt: number) => A;
  /** Extra time from a facilitator, for levels with a clock. */
  extend?: (ms: number) => A;
  wakeMs?: number;
}) {
  const [screen, setScreen] = useState<LevelScreen>("play");
  const [hint, setHint] = useState<string | null>(null);
  // For callbacks the 3D world holds on to: always the latest state.
  const stateRef = useRef(state);
  stateRef.current = state;
  const tickRef = useRef(tick);
  tickRef.current = tick;

  // Development only: lets a tester drive the level from the console.
  useEffect(() => {
    if (process.env.NODE_ENV === "production") return;
    (window as unknown as Record<string, unknown>).__mycelia = {
      dispatch,
      get: () => stateRef.current,
      run,
    };
  }, [dispatch, run]);

  // A facilitator's pause and extra time: asked of the server every few seconds while playing.
  const [paused, setPaused] = useState(false);
  const given = useRef(0);
  const extendRef = useRef(extend);
  extendRef.current = extend;
  useEffect(() => {
    if (screen !== "play") return;
    let live = true;
    let wasPaused = false;
    const check = async () => {
      if (!recording()) return;
      const c = await pollControl();
      if (!live || !c) return;
      if (c.paused !== wasPaused) {
        wasPaused = c.paused;
        record(c.paused ? "$pause" : "$resume");
        setPaused(c.paused);
        if (!c.paused) cue("open");
      }
      pauseStore.set({ paused: c.paused, by: c.by });
      // New extra time: the level gets the part it hasn't had yet.
      const more = c.extraMs - given.current;
      if (more > 0 && extendRef.current && stateRef.current.phase === "play") {
        given.current = c.extraMs;
        dispatch(extendRef.current(more));
      } else if (more > 0) given.current = c.extraMs;
    };
    void check();
    const id = setInterval(() => void check(), 4000);
    return () => {
      live = false;
      clearInterval(id);
      pauseStore.set({ paused: false, by: null });
      // Leaving the level while paused: the pause ends with it.
      if (wasPaused) record("$resume");
    };
  }, [screen, dispatch]);

  // Blasted out by the Gloom: the clock stops and the burst plays. The level waits while the
  // player reads what happened (BlastOverlay), and starts again when they're ready.
  const blasted = useSyncExternalStore(gloom.subscribe, () => gloom.get().blasted, () => gloom.get().blasted);
  useEffect(() => {
    if (blasted) record("$blast");
  }, [blasted]);

  const ticking = !!tick && state.phase === "play" && !paused && !blasted;
  useEffect(() => {
    if (!ticking) return;
    let last = performance.now();
    const id = setInterval(() => {
      const now = performance.now();
      const action = tickRef.current?.(now - last);
      if (action) dispatch(action);
      last = now;
    }, 250);
    return () => clearInterval(id);
  }, [ticking, dispatch]);

  // Every choice feeds the Gloom or shrinks it, from the first to the last of the level.
  useEffect(() => {
    gloom.reset(run.level);
    return () => gloom.reset(0);
  }, [run.level]);
  const fed = useRef<number | null>(null);
  useEffect(() => {
    const f = state.feed;
    if (!f || f.key === fed.current) return;
    fed.current = f.key;
    if (screen === "play") gloom.choice(f.tone, (f as { text?: string }).text);
  }, [state.feed, screen]);

  // The end: the Heartwood stirs (or doesn't), then the results.
  useEffect(() => {
    if (state.phase === "end" && screen === "play") {
      record("$end");
      setScreen("waking");
    }
  }, [state.phase, screen]);
  useEffect(() => {
    if (screen !== "waking") return;
    const id = setTimeout(() => setScreen("results"), wakeMs);
    return () => clearTimeout(id);
  }, [screen, wakeMs]);

  return {
    screen,
    /** Still playing (the brief counts as playing; the end sequence doesn't). */
    playing: screen === "play",
    /** For the world's `ending` prop: nothing while playing, then won or lost. */
    ending: (won: boolean) =>
      screen === "play" ? null : won ? ("won" as const) : ("lost" as const),
    stateRef,
    hint,
    setHint,
    toLog: () => setScreen("log"),
  };
}

export type LevelLife = ReturnType<typeof useLevel>;

/** How each mushroom looks right now, from one rule applied to the whole cast. */
export function castViews(view: (c: CastMember) => CastView) {
  return Object.fromEntries(CAST.map((c) => [c.id, view(c)])) as Record<CastId, CastView>;
}

/** The three screens after play, in order: the waking banner, the results, the Spore Log. */
export function LevelEnd({
  life,
  banner,
  results,
  log,
  onDone,
}: {
  life: Pick<LevelLife, "screen" | "toLog">;
  banner: string;
  results: Omit<ComponentProps<typeof LevelResults>, "onNext">;
  log: { question: string; help: string };
  onDone: (reflection?: string) => void;
}) {
  if (life.screen === "waking") return <EndBanner text={banner} />;
  if (life.screen === "results") {
    const g = gloom.get();
    const lost = healthLost(g);
    const stats = lost
      ? [...results.stats, ["Heartwood lost to the Gloom", `−${lost}`] as [string, string]]
      : results.stats;
    return <LevelResults {...results} stats={stats} onNext={life.toLog} />;
  }
  if (life.screen === "log") return <SporeLogModal {...log} onDone={onDone} />;
  return null;
}

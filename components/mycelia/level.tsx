import { useContext, useEffect, useRef, useState, useSyncExternalStore, type ComponentProps } from "react";

import { cue } from "./audio";
import { RestartLevelContext } from "./back";

import { forestOf } from "@/engine/grove/forest";

import { T } from "@/engine/grove/tuning";

import { CAST, type CastMember } from "./cast";
import type { CastView } from "./GroveWorld";
import { gloom, healthLost } from "./gloom";
import { castRules, type CastId } from "./level1";
import type { Run } from "./run";
import { mistakeStore } from "./levelbar";
import { pauseStore, pollControl, record, recording } from "./sync";
import { EndBanner, LevelResults, OutroCard, SporeLogModal } from "./ui";

/**
 * What every Mycelia level shares around its own rules: the level clock, the end sequence
 * (the Heartwood wakes, then the results, then the Spore Log) and a console hook for testers.
 * A level supplies its reducer, its panels and its words; this supplies the rest.
 */

/**
 * After play: first the last moment stays on screen until the player continues ("outro"), then
 * the camera turns to the Heartwood, then the results, then the Spore Log. Nothing moves on by
 * itself: each step waits for Continue (or Enter).
 */
export type LevelScreen = "play" | "outro" | "waking" | "results" | "log";

/** The last few things the level told the player, shown on the end card. */
export type Recent = { text: string; tone: "good" | "bad" | "neutral"; gloom?: boolean }[];

/** A Gloom message this recent at the end belongs on the end card. */
const GLOOM_RECENT_MS = 20_000;

/** The level is under way: past its brief, not yet over (levels name their middle phases differently). */
const inPlay = (phase: string) => phase !== "brief" && phase !== "end";

/** How long the Heartwood wakes before the results follow by themselves (skippable). */
const WAKE_MS = 4200;

type Feed = { key: number; tone: "good" | "bad" | "neutral" } | null;

export function useLevel<S extends { phase: string; feed?: Feed }, A>({
  state,
  dispatch,
  run,
  tick,
  extend,
  end,
  wakeMs = WAKE_MS,
}: {
  state: S;
  dispatch: (a: A) => void;
  run: Run;
  /** The level clock: called every 250 ms while the level is in its "play" phase. */
  tick?: (dt: number) => A;
  /** Extra time from a facilitator, for levels with a clock. */
  extend?: (ms: number) => A;
  /** Ends the level where it stands (after the Gloom blasts the player out). */
  end?: () => A;
  wakeMs?: number;
}) {
  const [screen, setScreen] = useState<LevelScreen>("play");
  const [hint, setHint] = useState<string | null>(null);
  // What the level said last, kept for the end card (the HUD that showed it goes away).
  const recentRef = useRef<Recent>([]);
  const [recent, setRecent] = useState<Recent>([]);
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
  const restart = useContext(RestartLevelContext);
  const restartRef = useRef(restart);
  restartRef.current = restart;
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
      // The facilitator started this level again, or reset the whole game.
      if (c.ended === "run") {
        live = false;
        window.location.reload();
        return;
      }
      if (c.ended === "level") {
        live = false;
        restartRef.current?.();
        return;
      }
      if (c.paused !== wasPaused) {
        wasPaused = c.paused;
        record(c.paused ? "$pause" : "$resume");
        setPaused(c.paused);
        if (!c.paused) cue("open");
      }
      pauseStore.set({ paused: c.paused, by: c.by });
      // New extra time: the level gets the part it hasn't had yet.
      const more = c.extraMs - given.current;
      if (more > 0 && extendRef.current && inPlay(stateRef.current.phase)) {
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
  // Blasted out: once the player has read why, the level ends as it stands (no second try).
  const blastDone = useSyncExternalStore(gloom.subscribe, () => gloom.get().blastDone, () => gloom.get().blastDone);
  const endRef = useRef(end);
  endRef.current = end;
  useEffect(() => {
    if (blastDone && stateRef.current.phase !== "end" && endRef.current) dispatch(endRef.current());
  }, [blastDone, dispatch]);

  const ticking = !!tick && inPlay(state.phase) && !paused && !blasted;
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
  // Creatures still circling at the end of the last level follow you in.
  useEffect(() => {
    gloom.reset(run.level, forestOf(run).gloom);
    mistakeStore.reset(run.level);
    return () => {
      gloom.reset(0);
      mistakeStore.reset(0);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [run.level]);
  const fed = useRef<number | null>(null);
  useEffect(() => {
    const f = state.feed;
    if (!f || f.key === fed.current) return;
    fed.current = f.key;
    const text = (f as { text?: string }).text;
    if (text) recentRef.current = [...recentRef.current, { text, tone: f.tone }].slice(-3);
    if (screen !== "play") return;
    gloom.choice(f.tone, text);
    if (f.tone === "bad") mistakeStore.bad(text);
  }, [state.feed, screen]);

  // The end: the last moment stays up until the player continues, then the Heartwood stirs (or
  // doesn't), then the results.
  useEffect(() => {
    if (state.phase === "end" && screen === "play") {
      record("$end");
      // The Gloom's last word (a creature joining, one driven away) was in a toast the end card
      // would cover: it goes on the card instead.
      const m = gloom.get().message;
      const said = m && Date.now() - m.key < GLOOM_RECENT_MS ? [{ text: m.text, tone: m.tone, gloom: true }] : [];
      setRecent([...recentRef.current, ...said]);
      gloom.hush();
      // Blasted out: the blast card was this moment's card, so on to the Heartwood.
      setScreen(gloom.get().blasted ? "waking" : "outro");
    }
  }, [state.phase, screen]);

  return {
    screen,
    /** Still playing (the brief counts as playing; the end sequence doesn't). */
    playing: screen === "play",
    /** For the world's `ending` prop: nothing while playing (or reading the end card), then won or lost. */
    ending: (won: boolean) =>
      screen === "play" || screen === "outro" ? null : won ? ("won" as const) : ("lost" as const),
    stateRef,
    hint,
    setHint,
    recent,
    /** How long the Heartwood plays before the results follow. */
    wakeMs,
    toWaking: () => setScreen("waking"),
    toResults: () => setScreen("results"),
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
  life: Pick<LevelLife, "screen" | "toLog" | "toWaking" | "toResults" | "recent" | "wakeMs">;
  banner: string;
  results: Omit<ComponentProps<typeof LevelResults>, "onNext">;
  log: { question: string; help: string };
  onDone: (reflection?: string) => void;
}) {
  if (life.screen === "outro")
    return (
      <OutroCard
        eyebrow={`Level ${results.level} · ${results.name} · ${results.won ? "complete" : "over"}`}
        title={results.title}
        recent={life.recent}
        onNext={life.toWaking}
      />
    );
  if (life.screen === "waking")
    return <EndBanner text={banner} ms={life.wakeMs} onNext={life.toResults} />;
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

/**
 * "Where you stand", for a level's brief: what the levels before it left behind, so the story
 * follows on from what the player actually did.
 */
export function standingFor(level: number, run: Run): string[] {
  const f = forestOf(run);
  const name = (id: CastId) => castRules(id).name;
  const out: string[] = [];
  const heard = run.clues.length;
  if (level === 2)
    out.push(
      run.clues.includes("morel")
        ? `${heard} of 5 shared in the council, Morel among them. Morel knows where the rot began.`
        : `${heard} of 5 shared in the council. Morel wasn't one of them, but has seen something since.`,
    );
  if (level === 3) {
    out.push(
      run.shortcut
        ? "Your warning arrived word for word: the grove knows the Old Pool is where the rot began."
        : "Your warning arrived garbled: not everyone is sure why the Old Pool matters.",
    );
    const wary = (["chanterelle", "bracket"] as CastId[]).filter((id) => run.trust[id] < T.guardedBelow);
    if (wary.length)
      out.push(`${wary.map(name).join(" and ")} ${wary.length === 1 ? "doesn't" : "don't"} trust you much yet: be ready to ask twice.`);
  }
  if (level === 4) {
    out.push(
      run.accord === "full"
        ? "Chanterelle and Bracket agreed to reopen the north spring. But the rot is still growing: nobody is sure why."
        : "Chanterelle and Bracket still disagree, and the rot is still growing.",
    );
    out.push(`You hold ${heard} clue${heard === 1 ? "" : "s"} from the council.`);
  }
  if (level === 5) {
    const helpers = CAST.filter((c) => run.trust[c.id] >= T.trustedAt).map((c) => name(c.id));
    out.push(
      helpers.length
        ? `${helpers.join(", ")} trust${helpers.length === 1 ? "s" : ""} you, and will hold the dark back as you work.`
        : "Nobody trusts you enough yet to hold the dark back unasked.",
    );
    out.push(
      run.accord === "full" || run.causeFound
        ? "The north spring is the way to get water to the Heartwood, and the grove knows it."
        : "Nobody is sure yet how to get water to the Heartwood.",
    );
  }
  if (f.gloom > 0) out.push(`${f.gloom} creature${f.gloom === 1 ? "" : "s"} of the Gloom followed you here.`);
  if (f.blight > 0) out.push(`Rot covers ${f.blight}% of the forest from earlier choices. Good choices here clear it.`);
  const open = f.threads.filter((t) => t.level < level).length;
  if (open) out.push(`Earlier levels left ${open} thing${open === 1 ? "" : "s"} undone. They can't be gone back to: what follows has to work without them.`);
  return out;
}

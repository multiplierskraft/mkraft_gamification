/**
 * Server-side replay of one level attempt. The browser records what the player did (the
 * reducer actions, plus a few world events such as finding a hidden mushroom); the server runs
 * them through the same reducers the browser used and decides the outcome. Along the way it
 * writes a decision record for every question the player answered: what was asked, what was
 * shown, what was chosen, and what it did.
 *
 * Time: ticks are not recorded. The level clocks (council, rot, Long Dark) are rebuilt from
 * the events' client timestamps in 250 ms steps, the same steps the browser uses, and the
 * caller checks those timestamps against the server's own clock.
 *
 * A facilitator can pause play and give extra time. The browser records `$pause` and `$resume`
 * (the clock stands still in between) and an `extend` action; the caller says how much paused
 * time and extra time the server actually allowed, and the replay grants no more than that.
 */
import { MENDS, isThreadId, openThreads, withMends, type Mend } from "./forest";
import { heartOf, type GloomState } from "./gloom";
import {
  CAST_RULES,
  REPLIES,
  castRules,
  council,
  level1Outcome,
  newCouncil,
  replyLabel,
  repliesFor,
  type Action as CouncilAction,
  type CastId,
  type Council,
  type ReplyId,
} from "./level1";
import {
  ECHOES,
  PHRASES,
  echoOf,
  level2Outcome,
  newRelay,
  phrasesFor,
  relay,
  type Phrase,
  type Relay,
  type RelayAction,
} from "./level2";
import {
  ACCORDS,
  ASKS,
  SIDES,
  accordOpen,
  accordsFor,
  askLabel,
  asksFor,
  knot,
  level3Outcome,
  newKnot,
  type Ask,
  type AccordId,
  type Knot,
  type KnotAction,
  type Side,
} from "./level3";
import {
  CAUSES,
  TRUE_CAUSE,
  causesFor,
  lab,
  level4Outcome,
  newLab,
  testsLeft,
  type CauseId,
  type Lab,
  type LabAction,
} from "./level4";
import {
  TASKS,
  choiceOrder,
  finale,
  level5Outcome,
  memoryOf,
  newFinale,
  taskOf,
  type Finale,
  type FinaleAction,
  type TaskId,
} from "./level5";
import { LEVEL1 } from "./placements";
import type { LevelOutcome, Run, Shadow } from "./run";
import { T } from "./tuning";

/** The browser's level clock ticks this often. */
export const TICK_MS = 250;
// Points for each hidden Level 1 mushroom found without listening for it: T.searchBonus.

/** One recorded player action. `$`-prefixed types are world events, not reducer actions. */
export type LevelEvent = {
  seq: number;
  type: string;
  payload: Record<string, unknown>;
  /** Browser clock (ms since epoch) when it happened. */
  clientTs: number;
};

export type Quality = "good" | "ok" | "bad" | "neutral";

export type DecisionOption = {
  id: string;
  text: string;
  quality?: Quality;
  /** False when the option was shown but couldn't be chosen yet. */
  available?: boolean;
};

export type Decision = {
  level: number;
  seq: number;
  clientTs: number;
  /** Time since the player's previous action in this level. */
  msSincePrevious: number | null;
  promptId: string;
  prompt: string;
  speaker: string | null;
  /** In the order the player saw them. */
  optionsShown: DecisionOption[];
  chosen: { id: string; text: string; quality: Quality; style: keyof Shadow | null };
  /** What changed: points, rot, dark, energy… and trust per mushroom. */
  effects: Record<string, number | Record<string, number>>;
  /** The coaching line the player was shown, if any. */
  coaching: string | null;
  context: Record<string, unknown>;
};

export type ReplayResult = {
  level: number;
  state: unknown;
  ended: boolean;
  outcome: LevelOutcome;
  decisions: Decision[];
  /** How many of each action and world event, for the report. */
  actions: Record<string, number>;
  gloom: { disasters: number; active: boolean; healthLost: number };
  /** Client time from the level's start to its last event. */
  elapsedMs: number;
  /** Events that were invalid or had no effect. */
  issues: string[];
};

type Feed = { key: number; text: string; tone: "good" | "bad" | "neutral"; points?: number } | null;
type Base = { phase: string; feed?: Feed };

type World = {
  /** Level 1: hidden mushrooms found, those found with the listening help, the one marked. */
  found: Set<CastId>;
  helped: Set<CastId>;
  listenFor: CastId | null;
};

type Machine<S extends Base, A> = {
  init: (run: Run) => S;
  reduce: (s: S, a: A, run: Run) => S;
  /** Level clock: an action for `dt` ms, if the level has one. */
  tick?: (dt: number) => A;
  /** The action that starts the clock. */
  starts: string;
  /** A recorded event as a reducer action, checked and with server-owned values filled in. */
  action: (e: LevelEvent, s: S, run: Run) => A | null;
  outcome: (s: S, world: World) => LevelOutcome;
  decide: (a: A, before: S, after: S, run: Run) => Omit<Decision, "level" | "seq" | "clientTs" | "msSincePrevious" | "effects"> | null;
};

// ── helpers ──────────────────────────────────────────────────────────────────

const oneOf = <T extends string>(v: unknown, list: readonly T[]): T | null =>
  typeof v === "string" && (list as readonly string[]).includes(v) ? (v as T) : null;

const CAST_IDS = CAST_RULES.map((c) => c.id);
const nameOf = (id: CastId) => castRules(id).name;
const toneQuality = (f: Feed): Quality => (f ? f.tone : "neutral");

/** Which shadow count went up: the leadership style of the choice. */
function styleOf(before: Shadow | undefined, after: Shadow | undefined): keyof Shadow | null {
  if (!before || !after) return null;
  const keys: (keyof Shadow)[] = ["collaborate", "command", "avoid"];
  return keys.find((k) => after[k] > before[k]) ?? null;
}

/** Numeric changes at the top level of the state (points, rot, dark…), plus trust maps. */
function effectsOf(before: object, after: object): Decision["effects"] {
  const out: Decision["effects"] = {};
  const b = before as Record<string, unknown>;
  const a = after as Record<string, unknown>;
  for (const k of Object.keys(a)) {
    if (k === "t") continue;
    if (typeof a[k] === "number" && typeof b[k] === "number" && a[k] !== b[k])
      out[k] = Math.round(((a[k] as number) - (b[k] as number)) * 1000) / 1000;
  }
  const tb = (b.trust ?? {}) as Record<string, number>;
  const ta = (a.trust ?? {}) as Record<string, number>;
  const trust: Record<string, number> = {};
  for (const k of Object.keys(ta))
    if (typeof ta[k] === "number" && ta[k] !== tb[k])
      trust[k] = Math.round((ta[k] - (tb[k] ?? 0)) * 1000) / 1000;
  if (Object.keys(trust).length) out.trust = trust;
  return out;
}

// ── Level 1 · Safe Soil ──────────────────────────────────────────────────────

const REPLY_STYLE: Record<ReplyId, keyof Shadow> = {
  more: "collaborate",
  why: "collaborate",
  risky: "command",
  gotit: "command",
  notnow: "avoid",
};

const L1: Machine<Council, CouncilAction> = {
  init: () => newCouncil(),
  reduce: (s, a) => council(s, a),
  tick: (dt) => ({ type: "tick", dt }),
  starts: "start",
  action: (e, _s, run) => {
    const p = e.payload;
    switch (e.type) {
      case "start":
        // The server's run decides these, never the browser.
        return { type: "start", relaxed: run.relaxed, at: e.clientTs, seed: run.seed ?? null };
      case "invite": {
        const id = oneOf(p.id, CAST_IDS);
        return id && { type: "invite", id };
      }
      case "interrupt": {
        const choice = oneOf(p.choice, ["wait", "let"] as const);
        return choice && { type: "interrupt", choice };
      }
      case "leave":
        return { type: "leave" };
      case "end":
        return { type: "end" };
      case "reply": {
        const reply = oneOf(p.reply, REPLIES.map((r) => r.id));
        return reply && { type: "reply", reply };
      }
    }
    return null;
  },
  outcome: (s, w) => {
    const o = level1Outcome(s);
    const searched = [...w.found].filter(
      (id) => LEVEL1.hidden.includes(id) && !w.helped.has(id),
    ).length;
    return { ...o, points: o.points + searched * T.searchBonus };
  },
  decide: (a, before, after) => {
    const talk = before.talk;
    if (a.type === "interrupt" && talk?.step === "interrupted" && talk.by) {
      const who = nameOf(talk.id);
      const by = nameOf(talk.by);
      const options: DecisionOption[] = [
        { id: "wait", text: `Let ${who} finish.`, quality: "good" },
        { id: "let", text: `Let ${by} speak`, quality: "bad" },
      ];
      const chosen = options.find((o) => o.id === a.choice)!;
      return {
        promptId: "L1.interrupt",
        prompt: `${by} cuts in: “${castRules(talk.by).interrupt}”`,
        speaker: talk.by,
        optionsShown: options,
        chosen: {
          id: chosen.id,
          text: chosen.text,
          quality: chosen.quality!,
          style: a.choice === "wait" ? "collaborate" : "avoid",
        },
        coaching: after.feed?.text ?? null,
        context: { speaking: talk.id, interruptedBy: talk.by },
      };
    }
    if (a.type === "reply" && talk?.step === "reply") {
      const r = REPLIES.find((x) => x.id === a.reply)!;
      return {
        promptId: "L1.reply",
        prompt: `${nameOf(talk.id)}: “${castRules(talk.id).idea}”`,
        speaker: talk.id,
        optionsShown: repliesFor(before.seed, talk.id).map((x) => ({
          id: x.id,
          text: replyLabel(talk.id, x.id),
          quality: x.good ? "good" : "bad",
        })),
        chosen: {
          id: r.id,
          text: replyLabel(talk.id, r.id),
          quality: r.good ? "good" : "bad",
          style: REPLY_STYLE[r.id],
        },
        coaching: r.coach,
        context: {
          voice: castRules(talk.id).voice,
          firstTry: before.members[talk.id].firstTry,
          elderSaid: r.line,
          councilMs: Math.round(before.t),
        },
      };
    }
    return null;
  },
};

// ── Level 2 · Signal Roots ───────────────────────────────────────────────────

const L2: Machine<Relay, RelayAction> = {
  init: (run) => newRelay(run),
  reduce: (s, a, run) => relay(s, a, run),
  tick: (dt) => ({ type: "tick", dt }),
  starts: "begin",
  action: (e) => {
    const p = e.payload;
    switch (e.type) {
      case "begin":
      case "heard":
      case "arrived":
      case "delivered":
      case "leave":
      case "end":
        return { type: e.type } as RelayAction;
      case "phrase": {
        const phrase = oneOf(p.phrase, PHRASES.map((x) => x.id));
        return phrase && { type: "phrase", phrase };
      }
      case "check": {
        const check = oneOf(p.check, ["confirm", "correct"] as const);
        return check && { type: "check", check };
      }
    }
    return null;
  },
  outcome: (s) => level2Outcome(s),
  decide: (a, before, after, run) => {
    const to = before.chain[before.hop];
    if (a.type === "phrase" && before.phase === "phrase") {
      const p = PHRASES.find((x) => x.id === a.phrase)!;
      const q = (id: Phrase): Quality => (id === "plain" ? "good" : "bad");
      return {
        promptId: "L2.phrase",
        prompt: `${nameOf(to)}: “${ECHOES[to]?.ask || "I'm listening. What did Morel see?"}”`,
        speaker: to,
        optionsShown: phrasesFor(before.seed, before.hop).map((x) => ({
          id: x.id,
          text: x.label,
          quality: q(x.id),
        })),
        chosen: {
          id: p.id,
          text: p.label,
          quality: q(p.id),
          style: styleOf(before.shadow, after.shadow),
        },
        coaching: p.coach,
        context: {
          hop: before.hop + 1,
          relayOrder: before.chain,
          listenerTrust: run.trust[to],
          misheard: after.hops[before.hop]?.misheard ?? null,
        },
      };
    }
    if (a.type === "check" && before.phase === "echo") {
      const misheard = !!before.hops[before.hop]?.misheard;
      const options: DecisionOption[] = [
        { id: "confirm", text: "Yes, that's it.", quality: misheard ? "bad" : "good" },
        { id: "correct", text: "Not quite — here it is again.", quality: misheard ? "good" : "bad" },
      ];
      const chosen = options.find((o) => o.id === a.check)!;
      return {
        promptId: "L2.check",
        prompt: `${nameOf(to)} says back: “${echoOf(before)}”`,
        speaker: to,
        optionsShown: options,
        chosen: {
          id: chosen.id,
          text: chosen.text,
          quality: toneQuality(after.feed),
          style: styleOf(before.shadow, after.shadow),
        },
        coaching: after.feed?.text ?? null,
        context: { hop: before.hop + 1, echoWasRight: !misheard },
      };
    }
    return null;
  },
};

// ── Level 3 · Knot & Rot ─────────────────────────────────────────────────────

const SIDE_IDS: Side[] = ["chanterelle", "bracket"];
const ACCORD_QUALITY: Record<AccordId, Quality> = { spring: "good", half: "ok", east: "bad" };

const L3: Machine<Knot, KnotAction> = {
  init: (run) => newKnot(run),
  reduce: (s, a) => knot(s, a),
  tick: (dt) => ({ type: "tick", dt }),
  starts: "begin",
  action: (e) => {
    const p = e.payload;
    switch (e.type) {
      case "begin":
      case "leave":
      case "end":
        return { type: e.type } as KnotAction;
      case "talk": {
        const side = oneOf(p.side, SIDE_IDS);
        return side && { type: "talk", side };
      }
      case "ask": {
        const ask = oneOf(p.ask, ASKS.map((x) => x.id));
        return ask && { type: "ask", ask };
      }
      case "accord": {
        const accord = oneOf(p.accord, ACCORDS.map((x) => x.id));
        // The reducer works out `promise` itself.
        return accord && { type: "accord", accord };
      }
    }
    return null;
  },
  outcome: (s) => level3Outcome(s),
  decide: (a, before, after) => {
    if (a.type === "ask" && before.talking) {
      const side = before.talking;
      const ask = ASKS.find((x) => x.id === a.ask)!;
      const q = (id: Ask): Quality => (id === "need" ? "good" : "bad");
      return {
        promptId: "L3.ask",
        prompt: `${nameOf(side)}: “${before.say[side] ?? SIDES[side].position}”`,
        speaker: side,
        optionsShown: asksFor(before.seed, side).map((x) => ({
          id: x.id,
          text: askLabel(side, x.id),
          quality: q(x.id),
        })),
        chosen: {
          id: ask.id,
          text: askLabel(side, ask.id),
          quality: toneQuality(after.feed),
          style: ask.shadow,
        },
        coaching: after.feed?.text ?? null,
        context: {
          side,
          trustBefore: before.trust[side],
          needsRevealedBefore: before.revealed[side],
          needRevealed:
            after.revealed[side] > before.revealed[side]
              ? SIDES[side].needs[before.revealed[side]]
              : null,
          rotBefore: Math.round(before.rot * 10) / 10,
        },
      };
    }
    if (a.type === "accord" && after.accord) {
      const chosen = ACCORDS.find((x) => x.id === a.accord)!;
      return {
        promptId: "L3.accord",
        prompt: "Propose an accord to Chanterelle and Bracket.",
        speaker: null,
        optionsShown: accordsFor(before.seed).map((x) => ({
          id: x.id,
          text: x.label,
          quality: ACCORD_QUALITY[x.id],
          available: accordOpen(before, x),
        })),
        chosen: {
          id: chosen.id,
          text: chosen.label,
          quality: ACCORD_QUALITY[chosen.id],
          style: styleOf(before.shadow, after.shadow),
        },
        coaching: null,
        context: {
          revealed: before.revealed,
          promiseKept: after.promiseKept,
          rot: Math.round(before.rot * 10) / 10,
        },
      };
    }
    return null;
  },
};

// ── Level 4 · Spore Logic ────────────────────────────────────────────────────

const CAUSE_IDS = CAUSES.map((c) => c.id);
const causeText = (id: CauseId) => CAUSES.find((c) => c.id === id)!.text;

const L4: Machine<Lab, LabAction> = {
  init: (run) => newLab(run),
  reduce: (s, a, run) => lab(s, a, run),
  tick: (dt) => ({ type: "tick", dt }),
  starts: "begin",
  action: (e) => {
    const p = e.payload;
    switch (e.type) {
      case "begin":
      case "askAll":
      case "toPick":
      case "toTest":
      case "rethink":
      case "giveUp":
        return { type: e.type } as LabAction;
      case "ask": {
        const id = oneOf(p.id, CAST_IDS);
        return id && { type: "ask", id };
      }
      case "look":
        return typeof p.id === "string" && p.id.length <= 40 ? { type: "look", id: p.id } : null;
      case "pick": {
        const cause = oneOf(p.cause, CAUSE_IDS);
        return cause && { type: "pick", cause };
      }
      case "test": {
        const cause = oneOf(p.cause, CAUSE_IDS);
        const size = oneOf(p.size, ["small", "big"] as const);
        return cause && size && { type: "test", cause, size };
      }
    }
    return null;
  },
  outcome: (s) => level4Outcome(s),
  decide: (a, before, after) => {
    const gather: DecisionOption[] = [
      { id: "askAll", text: "Who has something we haven't heard?", quality: "good" },
      { id: "toPick", text: "Go to the clue board", quality: "neutral" },
    ];
    if ((a.type === "askAll" || a.type === "toPick") && after !== before) {
      const chosen = gather.find((o) => o.id === a.type)!;
      return {
        promptId: "L4.gather",
        prompt: "Gather evidence: ask the whole grove, or go to the clue board?",
        speaker: null,
        optionsShown: gather,
        chosen: {
          id: chosen.id,
          text: chosen.text,
          quality: chosen.quality!,
          style: styleOf(before.shadow, after.shadow),
        },
        coaching: a.type === "askAll" ? (after.feed?.text ?? null) : null,
        context: {
          readings: before.readings,
          looked: before.looked,
          askedAll: before.askedAll,
          testsLeft: testsLeft(before),
        },
      };
    }
    if (a.type === "toTest" && after.phase === "test") {
      const picked = before.picked;
      return {
        promptId: "L4.pick",
        prompt: "Pick the three most likely causes to test.",
        speaker: null,
        optionsShown: causesFor(before.seed).map((c) => ({
          id: c.id,
          text: c.text,
          quality: c.id === TRUE_CAUSE ? "good" : "neutral",
        })),
        chosen: {
          id: picked.join(","),
          text: picked.map(causeText).join(" | "),
          quality: picked.includes(TRUE_CAUSE) ? "good" : "ok",
          style: null,
        },
        coaching: null,
        context: { picked, includesTrueCause: picked.includes(TRUE_CAUSE) },
      };
    }
    if (a.type === "test" && after.tests.length > before.tests.length) {
      const options: DecisionOption[] = [
        { id: "small", text: "Small, safe test", quality: "good" },
        { id: "big", text: "Big test", quality: "bad" },
      ];
      const chosen = options.find((o) => o.id === a.size)!;
      return {
        promptId: "L4.test",
        prompt: `Test: ${causeText(a.cause)}`,
        speaker: null,
        optionsShown: options,
        chosen: {
          id: chosen.id,
          text: chosen.text,
          quality: toneQuality(after.feed),
          style: styleOf(before.shadow, after.shadow),
        },
        coaching: after.feed?.text ?? null,
        context: {
          cause: a.cause,
          isTrueCause: a.cause === TRUE_CAUSE,
          testsLeftBefore: testsLeft(before),
        },
      };
    }
    if ((a.type === "rethink" || a.type === "giveUp") && before.phase === "test") {
      const options: DecisionOption[] = [
        { id: "rethink", text: "None of these? Rethink your three", quality: "good" },
        { id: "giveUp", text: "Stop testing", quality: before.found ? "good" : "bad" },
      ];
      const chosen = options.find((o) => o.id === a.type)!;
      return {
        promptId: "L4.next",
        prompt: "The tests so far: rethink the list, or stop testing?",
        speaker: null,
        optionsShown: options,
        chosen: { id: chosen.id, text: chosen.text, quality: chosen.quality!, style: null },
        coaching: null,
        context: { tests: before.tests, testsLeft: testsLeft(before) },
      };
    }
    return null;
  },
};

// ── Level 5 · Heartwood Accord ───────────────────────────────────────────────

const TASK_IDS = TASKS.map((t) => t.id);

const L5: Machine<Finale, FinaleAction> = {
  init: (run) => newFinale(run),
  reduce: (s, a) => finale(s, a),
  tick: (dt) => ({ type: "tick", dt }),
  starts: "begin",
  action: (e, s, run) => {
    const p = e.payload;
    switch (e.type) {
      case "begin":
      case "close":
      case "rest":
      case "end":
        return { type: e.type } as FinaleAction;
      case "open": {
        const id = oneOf(p.id, TASK_IDS);
        return id && { type: "open", id };
      }
      case "choose": {
        const index = typeof p.index === "number" ? p.index : -1;
        const task = s.open ? taskOf(s.open) : null;
        if (!task || !Number.isInteger(index) || index < 0 || index >= task.choices(run).length)
          return null;
        // The server's run, never the browser's.
        return { type: "choose", index, run };
      }
    }
    return null;
  },
  outcome: (s) => level5Outcome(s),
  decide: (a, before, after, run) => {
    if (a.type === "choose" && before.open) {
      const task = taskOf(before.open as TaskId);
      const choices = task.choices(run);
      const c = choices[a.index];
      return {
        promptId: `L5.${task.id}`,
        prompt: `${task.title}. ${task.prompt} ${memoryOf(task.id, run)}`,
        speaker: task.at,
        optionsShown: choiceOrder(before.seed, task.id, choices.length).map((i) => ({
          id: choices[i].id,
          text: choices[i].label,
          quality: choices[i].quality,
        })),
        chosen: { id: c.id, text: c.label, quality: c.quality, style: c.shadow },
        coaching: c.line,
        context: {
          darkBefore: Math.round(before.dark * 1000) / 1000,
          energyBefore: before.energy,
          tasksDoneBefore: Object.keys(before.done).length,
        },
      };
    }
    if (a.type === "rest" && after.rested && !before.rested) {
      return {
        promptId: "L5.rest",
        prompt: "Pause to celebrate (+energy, once)?",
        speaker: null,
        optionsShown: [{ id: "rest", text: "Pause to celebrate", quality: "neutral" }],
        chosen: { id: "rest", text: "Pause to celebrate", quality: "neutral", style: null },
        coaching: after.feed?.text ?? null,
        context: { darkBefore: before.dark, energyBefore: before.energy },
      };
    }
    return null;
  },
};

// ── Replay ───────────────────────────────────────────────────────────────────

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const MACHINES: Record<number, Machine<any, any>> = { 1: L1, 2: L2, 3: L3, 4: L4, 5: L5 };

export const isLevel = (n: number): n is 1 | 2 | 3 | 4 | 5 => n >= 1 && n <= 5 && Number.isInteger(n);

/**
 * Plays a level's recorded events through its rules.
 * `endTs`: the browser time the level ended, so a clock that ran out is rebuilt to the end.
 */
export function replayLevel(
  level: number,
  run: Run,
  events: LevelEvent[],
  opts: {
    endTs?: number;
    /** Most paused time to allow (the facilitator's pauses that covered this attempt). */
    maxPauseMs?: number;
    /** Extra time the facilitator gave this attempt. */
    maxExtendMs?: number;
  } = {},
): ReplayResult {
  const m = MACHINES[level];
  if (!m) throw new Error(`No level ${level}`);
  const issues: string[] = [];
  const actions: Record<string, number> = {};
  const decisions: Decision[] = [];
  const world: World = {
    found: new Set(CAST_IDS.filter((id) => !LEVEL1.hidden.includes(id))),
    helped: new Set(),
    listenFor: null,
  };
  let s = m.init(run) as Base;
  // The Gloom: poor choices feed it, good ones shrink it; two in a row bring a disaster. Any
  // still circling at the end of the last level follow you into this one.
  const g = {
    gloom: Math.max(0, Math.min(T.gloomCarryMax, run.forest?.gloom ?? 0)),
    pending: false,
    active: false,
    disasters: 0,
    bad: 0,
    good: 0,
    mended: 0,
  };
  // Unfinished business from earlier levels, answered during this one.
  const open = new Set(openThreads(run, level).map((t) => t.id));
  const mends: Mend[] = [];
  const feedGloom = (tone: "good" | "bad" | "neutral") => {
    if (tone === "bad") g.bad += 1;
    else if (tone === "good") g.good += 1;
    if (tone === "bad") {
      const n = g.gloom + 1;
      if (n >= T.disasterAt && !g.active) {
        g.active = true;
        g.disasters += 1;
      }
      g.gloom = n;
    } else if (tone === "good") {
      g.gloom = Math.max(0, g.gloom - 1);
      if (g.gloom === 0) g.active = false;
    }
  };

  let clock: number | null = null; // client time the level clock last ticked to
  let pausedAt: number | null = null;
  let pauseLeft = opts.maxPauseMs ?? 0;
  let extendLeft = opts.maxExtendMs ?? 0;
  let firstTs: number | null = null;
  let lastTs: number | null = null;
  const advance = (to: number) => {
    if (!m.tick || clock === null || pausedAt !== null) return;
    while (to - clock >= TICK_MS && s.phase !== "end") {
      s = m.reduce(s, m.tick(TICK_MS), run);
      clock += TICK_MS;
    }
  };
  const apply = (a: unknown, e: LevelEvent) => {
    const before = s;
    const after = m.reduce(before, a, run) as Base;
    if (after === before) {
      issues.push(`#${e.seq} ${e.type}: no effect`);
      return;
    }
    s = after;
    if (after.feed && after.feed !== before.feed) feedGloom(after.feed.tone);
    const d = m.decide(a, before, after, run);
    if (d)
      decisions.push({
        ...d,
        level,
        seq: e.seq,
        clientTs: e.clientTs,
        msSincePrevious: lastTs === null ? null : e.clientTs - lastTs,
        effects: effectsOf(before, after),
      });
  };

  const sorted = [...events].sort((a, b) => a.seq - b.seq);
  for (const e of sorted) {
    if (!Number.isFinite(e.clientTs)) {
      issues.push(`#${e.seq}: bad timestamp`);
      continue;
    }
    if (lastTs !== null && e.clientTs < lastTs) {
      issues.push(`#${e.seq}: timestamp went backwards`);
      continue;
    }
    advance(e.clientTs);
    actions[e.type] = (actions[e.type] ?? 0) + 1;

    if (e.type === "$end") {
      lastTs = e.clientTs;
      continue;
    }
    // A facilitator's pause: the clock stands still, for as long as the server allows.
    if (e.type === "$pause") {
      if (pausedAt === null) pausedAt = e.clientTs;
      lastTs = e.clientTs;
      continue;
    }
    if (e.type === "$resume") {
      if (pausedAt !== null) {
        const skip = Math.min(e.clientTs - pausedAt, pauseLeft);
        if (skip < e.clientTs - pausedAt) issues.push(`#${e.seq} $resume: pause longer than allowed`);
        pauseLeft -= skip;
        const from = pausedAt;
        pausedAt = null;
        // The allowed part is skipped; any rest counts as play time.
        if (clock !== null) clock = Math.max(clock, from) + skip;
        advance(e.clientTs);
      }
      lastTs = e.clientTs;
      continue;
    }
    if (e.type === "extend") {
      const ms = Math.min(typeof e.payload.ms === "number" ? Math.max(0, e.payload.ms) : 0, extendLeft);
      if (!m.tick || ms <= 0) {
        issues.push(`#${e.seq} extend: not allowed`);
        continue;
      }
      extendLeft -= ms;
      apply({ type: "extend", ms }, e);
      lastTs = e.clientTs;
      continue;
    }
    // Going back to unfinished business: one answer to it, from the run's own list.
    if (e.type === "$mend") {
      const thread = e.payload.thread;
      const mend = isThreadId(thread) ? MENDS[thread] : null;
      const opt = mend?.options.find((o) => o.id === e.payload.option);
      if (!mend || !opt || !isThreadId(thread) || !open.has(thread) || s.phase === "end") {
        issues.push(`#${e.seq} $mend: not allowed`);
        lastTs = e.clientTs;
        continue;
      }
      const tone = opt.quality === "good" ? "good" : opt.quality === "bad" ? "bad" : "neutral";
      feedGloom(tone);
      if (opt.quality === "good") {
        open.delete(thread);
        mends.push({ thread, option: opt.id });
        g.mended += 1;
      }
      decisions.push({
        level,
        seq: e.seq,
        clientTs: e.clientTs,
        msSincePrevious: lastTs === null ? null : e.clientTs - lastTs,
        promptId: `mend.${thread}`,
        prompt: `${mend.title}. ${mend.prompt}`,
        speaker: mend.owner,
        optionsShown: mend.options.map((o) => ({ id: o.id, text: o.label, quality: o.quality })),
        chosen: { id: opt.id, text: opt.label, quality: opt.quality, style: opt.quality === "good" ? "collaborate" : opt.quality === "bad" ? "command" : "avoid" },
        effects: {},
        coaching: opt.quality === "good" ? mend.resolved : opt.line,
        context: { thread, fromLevel: run.forest?.threads.find((t) => t.id === thread)?.level ?? null },
      });
      lastTs = e.clientTs;
      continue;
    }
    if (e.type === "$found" || e.type === "$listen") {
      const id = oneOf(e.payload.id, LEVEL1.hidden);
      if (level !== 1 || !id || s.phase !== "play") issues.push(`#${e.seq} ${e.type}: ignored`);
      else if (e.type === "$listen") world.listenFor = id;
      else if (!world.found.has(id)) {
        world.found.add(id);
        if (world.listenFor === id) {
          world.helped.add(id);
          world.listenFor = null;
        }
      }
      lastTs = e.clientTs;
      continue;
    }
    const a = m.action(e, s, run);
    if (!a) {
      issues.push(`#${e.seq} ${e.type}: not allowed here`);
      continue;
    }
    if (e.type === m.starts && clock === null) {
      clock = e.clientTs;
      firstTs = e.clientTs;
    }
    // Level 1 can't be played around: a mushroom still hidden can't be invited.
    if (level === 1 && e.type === "invite" && !world.found.has((a as { id: CastId }).id)) {
      issues.push(`#${e.seq} invite: not found yet`);
      continue;
    }
    apply(a, e);
    lastTs = e.clientTs;
  }
  if (opts.endTs !== undefined && lastTs !== null && opts.endTs >= lastTs) advance(opts.endTs);

  const gloomState: GloomState = {
    level,
    gloom: g.gloom,
    pending: false,
    disaster: g.active ? { kind: "landslide", x: 0, z: 0, r: 0, born: 0 } : null,
    disasters: g.disasters,
    message: null,
    bad: g.bad,
    good: g.good,
    mended: g.mended,
  };
  const outcome = heartOf(withMends(m.outcome(s, world), mends, run), gloomState);
  return {
    level,
    state: s,
    ended: s.phase === "end",
    outcome,
    decisions,
    actions,
    gloom: {
      disasters: g.disasters,
      active: g.active,
      healthLost: g.disasters * T.disasterCost + (g.active ? T.disasterCost : 0),
    },
    elapsedMs: firstTs !== null && lastTs !== null ? lastTs - firstTs : 0,
    issues,
  };
}

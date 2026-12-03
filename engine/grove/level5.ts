/**
 * Level 5 · Heartwood Accord — the final crisis.
 *
 * The Long Dark rolls in. Four things must happen before it reaches the Heartwood: route the
 * water, settle a last flare-up, send the final message, and hear the quietest voice. Each
 * is a quick choice at one mushroom. Everything earlier counts: mushrooms who trust you hold
 * back the dark on their own, the shortcut root and the accord open better routes, and a
 * tired Elder burns out. Pure rules.
 */
import type { CastId } from "./level1";
import type { LevelOutcome, Run, Shadow } from "./run";
import { T } from "./tuning";
import { shuffled, type Seed } from "./variation";

export type TaskId = "water" | "flare" | "message" | "quiet";
type Quality = "good" | "ok" | "bad";

export type Choice = {
  /** Stable within its task (e.g. "spring"), for the decision log and for content editing. */
  id: string;
  label: string;
  quality: Quality;
  shadow: keyof Shadow;
  line: string;
};

export type Task = {
  id: TaskId;
  at: CastId;
  title: string;
  prompt: string;
  /** The three answers, in their canonical order (the screen rotates them). */
  options: Choice[];
  /** Words that replace an option's when the run makes it different (see `choices`). */
  alt: Record<string, Partial<Pick<Choice, "label" | "line" | "quality">>>;
  /** The answers for this run. */
  choices: (run: Run) => Choice[];
};

const with_ = (options: Choice[], id: string, patch: Partial<Choice>) =>
  options.map((o) => (o.id === id ? { ...o, ...patch } : o));

/** What changes with the run: the spring is only sure if it was found or agreed on. */
function choicesFor(t: Task, run: Run): Choice[] {
  if (t.id === "water" && !(run.accord === "full" || run.causeFound))
    return with_(t.options, "spring", t.alt.springUnsure);
  if (t.id === "message" && run.shortcut) return with_(t.options, "say-back", t.alt.shortcut);
  return t.options;
}

export const TASKS: Task[] = [
  {
    id: "water",
    at: "bracket",
    title: "Route the water",
    prompt: "Bracket stands at the roots. “Where do we send the water, Elder?”",
    options: [
      {
        id: "spring",
        label: "Through the reopened north spring — moving water, straight to the Heartwood.",
        quality: "good",
        shadow: "collaborate",
        line: "The spring runs clear. Both root systems carry it together.",
      },
      {
        id: "east",
        label: "Through the east roots. They're dry anyway.",
        quality: "ok",
        shadow: "command",
        line: "It works, but the west roots feel passed over again.",
      },
      {
        id: "flood",
        label: "Flood everything. There's no time to think.",
        quality: "bad",
        shadow: "command",
        line: "The water spreads the rot further. The dark moves closer.",
      },
    ],
    alt: {
      springUnsure: {
        label: "Through the north spring — if we can clear it in time.",
        quality: "ok",
        line: "The stones come out slowly. Some water gets through.",
      },
    },
    choices: () => [],
  },
  {
    id: "flare",
    at: "puffball",
    title: "The last flare-up",
    prompt: "Puffball and Inkcap are shouting over who goes first. Everyone is watching you.",
    options: [
      {
        id: "ask-needs",
        label: "“Stop. What does each of you need right now?”",
        quality: "good",
        shadow: "collaborate",
        line: "Puffball needs to feel useful; Inkcap needs to be sure. Puffball carries, Inkcap checks.",
      },
      {
        id: "decide",
        label: "“I'll decide. Puffball goes first. Move.”",
        quality: "ok",
        shadow: "command",
        line: "It's fast. Inkcap goes quiet and stops checking.",
      },
      {
        id: "not-now",
        label: "“Not now — we don't have time for this.”",
        quality: "bad",
        shadow: "avoid",
        line: "The argument follows everyone into the dark.",
      },
    ],
    alt: {},
    choices: () => [],
  },
  {
    id: "message",
    at: "chanterelle",
    title: "The final message",
    prompt:
      "Everyone must start at the same moment. Chanterelle will pass the signal along the roots.",
    options: [
      {
        id: "say-back",
        label: "“Tell everyone to start when you say ‘Go.’ Then repeat it back to me.”",
        quality: "good",
        shadow: "collaborate",
        line: "It arrives clearly. Everyone starts together.",
      },
      {
        id: "plain",
        label: "“Tell everyone to start when you say ‘Go.’ We have to hurry.”",
        quality: "ok",
        shadow: "command",
        line: "Most hear it. Two roots start late.",
      },
      {
        id: "protocol",
        label: "“Tell everyone to start on my signal.”",
        quality: "bad",
        shadow: "command",
        line: "Nobody is sure what “my signal” is. The roots start at different times.",
      },
    ],
    alt: {
      shortcut: {
        line: "It races down the shortcut root you opened. Everyone starts together.",
      },
    },
    choices: () => [],
  },
  {
    id: "quiet",
    at: "morel",
    title: "The quietest voice",
    prompt: "Morel hasn't said a word tonight. It keeps looking at the Heartwood.",
    options: [
      {
        id: "ask-morel",
        label: "“Morel — what are we missing?”",
        quality: "good",
        shadow: "collaborate",
        line: "“The Heartwood's roots need light as well as water.” Morel lights the way.",
      },
      {
        id: "reassure",
        label: "“We've got this. Stay close, Morel.”",
        quality: "ok",
        shadow: "command",
        line: "Morel nods and says nothing. The last piece stays unsaid.",
      },
      {
        id: "press-on",
        label: "Keep going. There's no time to stop and ask.",
        quality: "bad",
        shadow: "avoid",
        line: "Morel's idea is never heard. The Heartwood stays half in shadow.",
      },
    ],
    alt: {},
    choices: () => [],
  },
];
for (const t of TASKS) t.choices = (run) => choicesFor(t, run);

export const taskOf = (id: TaskId) => TASKS.find((t) => t.id === id)!;

/**
 * What each task's mushroom remembers from earlier in the run: one line, added to its prompt,
 * so the finale answers to what you did before (and the player sees why a choice is or isn't sure).
 */
export const MEMORY: Record<TaskId, Record<string, string>> = {
  water: {
    accord: "Since the accord at the pool, the north spring runs again. Both banks are ready to carry the water.",
    cause: "You proved the blocked north spring was the cause. The stones are still in the channel.",
    none: "Nobody is sure the north spring is the answer. The accord and the cause were both left open.",
  },
  flare: {
    trusted: "They both trust you to be fair to them.",
    wary: "Neither of them is sure you'll be fair.",
  },
  message: {
    clear: "Your last warning travelled the roots without a single mistake. They'll listen for your words.",
    garbled: "Last time the warning arrived garbled. Some roots still doubt what they hear.",
  },
  quiet: {
    heard: "At the council you made room for Morel. Morel remembers.",
    unheard: "At the council Morel was never really heard.",
  },
};

/** Which memory a task's mushroom has, from the run. */
export function memoryOf(id: TaskId, run: Run): string {
  const m = MEMORY[id];
  if (id === "water") return run.accord === "full" ? m.accord : run.causeFound ? m.cause : m.none;
  if (id === "flare")
    return (run.trust.puffball ?? 0) >= 0.6 && (run.trust.inkcap ?? 0) >= 0.6 ? m.trusted : m.wary;
  if (id === "message") return run.shortcut ? m.clear : m.garbled;
  return run.clues.includes("morel") ? m.heard : m.unheard;
}

/** What an answer of each quality does (the numbers are in tuning.ts). */
const effect = (q: Quality) =>
  q === "good"
    ? { dark: T.l5GoodDark, light: T.l5GoodLight, energy: -T.l5GoodEnergy, points: T.l5GoodPoints }
    : q === "ok"
      ? { dark: T.l5OkDark, light: T.l5OkLight, energy: -T.l5OkEnergy, points: T.l5OkPoints }
      : { dark: T.l5BadDark, light: T.l5BadLight, energy: -T.l5BadEnergy, points: T.l5BadPoints };

/**
 * The positions of a task's answers (indexes into `task.choices(run)`) in the order this run
 * shows them. Without a seed: turned by the task's place in the list, as before.
 */
export function choiceOrder(seed: Seed, id: TaskId, count: number): number[] {
  const k = TASKS.findIndex((t) => t.id === id);
  return shuffled(
    seed,
    `L5.${id}`,
    Array.from({ length: count }, (_, i) => i),
    k,
  );
}

export type Finale = {
  phase: "brief" | "play" | "end";
  /** How far the Long Dark has come, 0–1. */
  dark: number;
  /** How awake the Heartwood is, 0–1. */
  light: number;
  energy: number;
  /** The Elder's energy coming into the finale, to report the change. */
  startEnergy: number;
  done: Partial<Record<TaskId, Quality>>;
  open: TaskId | null;
  rested: boolean;
  points: number;
  shadow: Shadow;
  feed: { key: number; text: string; tone: "good" | "bad" | "neutral"; points?: number } | null;
  /** Mushrooms who trust you (0.8+) and hold back the dark without being asked. */
  helpers: CastId[];
  relaxed: boolean;
  shortcut: boolean;
  /** The run's seed (for the order answers are shown in). */
  seed: Seed;
};

export function newFinale(run: Run): Finale {
  const helpers = (Object.keys(run.trust) as CastId[]).filter(
    (id) => run.trust[id] >= T.trustedAt,
  );
  return {
    phase: "brief",
    dark: Math.max(0, T.darkStart - helpers.length * T.helperHeadStart),
    light: 0,
    energy: run.energy,
    startEnergy: run.energy,
    done: {},
    open: null,
    rested: false,
    points: 0,
    shadow: { command: 0, avoid: 0, collaborate: 0 },
    feed: null,
    helpers,
    relaxed: run.relaxed,
    shortcut: run.shortcut,
    seed: run.seed ?? null,
  };
}

export type FinaleAction =
  | { type: "begin" }
  | { type: "tick"; dt: number }
  /** A facilitator gave extra time: the Long Dark goes back by as much as it would come in it. */
  | { type: "extend"; ms: number }
  | { type: "open"; id: TaskId }
  | { type: "close" }
  | { type: "choose"; index: number; run: Run }
  | { type: "rest" }
  /** End the level where it stands (the Gloom blasted the player out). */
  | { type: "end" };

const fb = (text: string, tone: "good" | "bad" | "neutral", points?: number) => ({
  key: Date.now() + Math.random(),
  text,
  tone,
  points,
});

export const tasksDone = (s: Finale) => Object.keys(s.done).length;

/** How fast the Long Dark comes, per second. A tired Elder lets it speed up. */
export const darkRate = (s: Finale) =>
  (1 / T.longDarkSeconds) *
  (s.relaxed ? T.relaxedPace : 1) *
  Math.max(T.darkRateFloor, 1 - s.helpers.length * T.helperSlow) *
  (s.energy < T.tiredBelow ? T.tiredPace : 1);

/** Time left before the dark arrives, ms, at the pace it's coming now. */
export const darkLeft = (s: Finale) => ((1 - s.dark) / darkRate(s)) * 1000;

export function finale(s: Finale, a: FinaleAction): Finale {
  switch (a.type) {
    case "begin":
      return { ...s, phase: "play" };
    case "tick": {
      if (s.phase !== "play") return s;
      const dark = s.dark + (a.dt / 1000) * darkRate(s);
      return dark >= 1 ? { ...s, dark: 1, phase: "end", open: null } : { ...s, dark };
    }
    case "extend": {
      if (s.phase !== "play" || a.ms <= 0) return s;
      const back = (a.ms / 1000 / T.longDarkSeconds) * (s.relaxed ? T.relaxedPace : 1);
      return { ...s, dark: Math.max(0, s.dark - back) };
    }
    case "open":
      return s.phase === "play" && !s.done[a.id] ? { ...s, open: a.id } : s;
    // Once a task is open, you have to make the call.
    case "close":
      return s;
    case "end":
      return s.phase === "play" ? { ...s, phase: "end", open: null } : s;
    case "choose": {
      if (!s.open || s.phase !== "play") return s;
      const task = taskOf(s.open);
      const c = task.choices(a.run)[a.index];
      const e = effect(c.quality);
      const shortcutBonus =
        s.open === "message" && s.shortcut && c.quality === "good" ? -T.shortcutPushBack : 0;
      const next: Finale = {
        ...s,
        open: null,
        done: { ...s.done, [s.open]: c.quality },
        // Every mushroom who trusts you holds the dark back a little more as each task is done.
        dark: Math.max(
          0,
          Math.min(1, s.dark + e.dark + shortcutBonus - s.helpers.length * T.helperPushBack),
        ),
        light: Math.min(1, s.light + e.light),
        energy: Math.max(0, s.energy + e.energy),
        points: s.points + e.points,
        shadow: { ...s.shadow, [c.shadow]: s.shadow[c.shadow] + 1 },
        feed: fb(
          c.line,
          c.quality === "good" ? "good" : c.quality === "bad" ? "bad" : "neutral",
          e.points || undefined,
        ),
      };
      return tasksDone(next) === TASKS.length ? { ...next, phase: "end" } : next;
    }
    case "rest":
      // "Celebrate progress": the Elder catches breath. Once, and the dark moves while you do.
      if (s.rested || s.phase !== "play") return s;
      return {
        ...s,
        rested: true,
        energy: Math.min(100, s.energy + T.restEnergy),
        dark: Math.min(1, s.dark + T.restDark),
        feed: fb("You stop to thank the grove for how far it has come. Everyone breathes.", "good"),
      };
  }
}

/** The Heartwood wakes only if every task was done before the dark arrived. */
export const woke = (s: Finale) => tasksDone(s) === TASKS.length && s.dark < 1;

export function level5Outcome(s: Finale): LevelOutcome {
  const good = Object.values(s.done).filter((q) => q === "good").length;
  return {
    level: 5,
    won: woke(s),
    points: s.points + (woke(s) ? Math.round((1 - s.dark) * T.wakeBonus) : 0),
    kind: "growth",
    shadow: s.shadow,
    summary: woke(s)
      ? `The Heartwood woke before the Long Dark was ${Math.round(s.dark * 100)}% of the way in`
      : s.dark >= 1
        ? "The Long Dark reached the Heartwood"
        : `The level ended with ${tasksDone(s)} of 4 tasks done`,
    skills: { strategy: Math.max(5, Math.min(100, 25 + good * 18 + (woke(s) ? 10 : 0))) },
    carry: { energy: s.energy - s.startEnergy, finale: { ...s.done } },
  };
}

/**
 * Level 4 · Spore Logic — find what is really causing the rot.
 *
 * Clues come from Level 1 (the mushrooms who glowed told you) and from readings you gather
 * now. Mushrooms that don't trust you keep their reading to themselves unless you ask the
 * grove "Who has something we haven't heard?". Pick three possible causes, then test them:
 * small safe tests or big risky ones. Pure rules.
 */
import { CAST_RULES, type CastId } from "./level1";
import { LEVEL4 } from "./placements";
import type { LevelOutcome, Run, Shadow } from "./run";
import { T } from "./tuning";
import { shuffled, type Seed } from "./variation";

export type CauseId = "dry" | "cold" | "spring" | "east" | "age" | "flood";

export const CAUSES: { id: CauseId; text: string; result: string }[] = [
  {
    id: "dry",
    text: "Dry weather is causing the rot.",
    result: "Watering the patch changed nothing. The rot kept growing.",
  },
  {
    id: "cold",
    text: "Cold nights are causing the rot.",
    result: "Warming the patch at night changed nothing.",
  },
  {
    id: "spring",
    text: "The blocked north spring left the old pool still, and still water grew the rot.",
    result: "Fresh moving water reached the patch — and the rot stopped spreading. This is it.",
  },
  {
    id: "east",
    text: "The east roots are spreading the rot.",
    result: "Cutting the patch off from the east roots changed nothing.",
  },
  {
    id: "age",
    text: "The grove is simply too old.",
    result: "Young roots in the patch rotted just as fast.",
  },
  {
    id: "flood",
    text: "Too much water is causing the rot.",
    result: "Draining the patch made the roots weaker, not better.",
  },
];
export const TRUE_CAUSE: CauseId = "spring";

/** What each mushroom can tell you now, and which causes it points to. */
export const READINGS: Record<CastId, { text: string; points: CauseId[] }> = {
  morel: {
    text: "The water in the old pool smells sour, and it doesn't move.",
    points: ["spring"],
  },
  inkcap: {
    text: "Spores spread from the north side of the pool, not the east.",
    points: ["spring"],
  },
  bracket: { text: "The north spring channel is still blocked with stones.", points: ["spring"] },
  puffball: { text: "It's colder, yes — but the rot spread in the warm weeks too.", points: [] },
  chanterelle: { text: "The east roots are dry, but they aren't rotten.", points: [] },
};

/**
 * Which mushroom points you to each thing in the hollow. A thing only shows (and can be looked
 * at) once that mushroom has shared its reading.
 */
export const CLUE_FROM: Record<string, CastId> = {
  puddle: "morel",
  drift: "inkcap",
  channel: "bracket",
  stump: "puffball",
  roots: "chanterelle",
};

/** This mushroom has told you about this thing: it shows in the hollow now. */
export const clueUnlocked = (s: Pick<Lab, "readings">, id: string) =>
  !CLUE_FROM[id] || s.readings.includes(CLUE_FROM[id]);

/** Level 1 clues, and which causes they point to. */
export const CLUE_POINTS: Record<CastId, CauseId[]> = {
  morel: ["spring"],
  inkcap: ["spring"],
  bracket: ["spring"],
  puffball: ["cold"],
  chanterelle: ["dry", "east"],
};

/** The causes in the order this run shows them on the clue board. */
export const causesFor = (seed: Seed) => shuffled(seed, "L4.causes", CAUSES);

export type Lab = {
  phase: "brief" | "gather" | "pick" | "test" | "end";
  /** The run's seed (for the order causes are shown in). */
  seed: Seed;
  /** Readings gathered this level. */
  readings: CastId[];
  /** Things in the hollow you've walked up to and looked at. */
  looked: string[];
  /** Asked the whole grove for unheard data: everyone will share now. */
  askedAll: boolean;
  picked: CauseId[];
  tests: { cause: CauseId; size: "small" | "big"; found: boolean }[];
  found: boolean;
  bigMisses: number;
  points: number;
  shadow: Shadow;
  feed: { key: number; text: string; tone: "good" | "bad" | "neutral"; points?: number } | null;
  say: Partial<Record<CastId, string>>;
  /** Time on the level clock, ms, and extra time a facilitator gave. */
  t: number;
  extraMs: number;
};

/** Time left on the level clock, ms (relaxed mode has no limit). */
export const labLeft = (s: Lab, relaxed: boolean) =>
  relaxed ? Infinity : T.levelSeconds * 1000 + (s.extraMs ?? 0) - (s.t ?? 0);

/** Most causes you can test at once (you can pick fewer). */
export const MAX_PICKS = 3;

export const newLab = (run?: Pick<Run, "seed"> | null): Lab => ({
  phase: "brief",
  seed: run?.seed ?? null,
  readings: [],
  looked: [],
  askedAll: false,
  picked: [],
  tests: [],
  found: false,
  bigMisses: 0,
  points: 0,
  shadow: { command: 0, avoid: 0, collaborate: 0 },
  feed: null,
  say: {},
  t: 0,
  extraMs: 0,
});

export type LabAction =
  | { type: "begin" }
  | { type: "ask"; id: CastId }
  | { type: "look"; id: string }
  | { type: "askAll" }
  | { type: "toPick" }
  | { type: "pick"; cause: CauseId }
  | { type: "toTest" }
  | { type: "rethink" }
  | { type: "test"; cause: CauseId; size: "small" | "big" }
  /** Stop: the level ends with what you know (the cause, if not found, carries forward). */
  | { type: "giveUp" }
  /** The level clock (T.levelSeconds); a facilitator's extra time adds to it. */
  | { type: "tick"; dt: number }
  | { type: "extend"; ms: number };

const fb = (text: string, tone: "good" | "bad" | "neutral", points?: number) => ({
  key: Date.now() + Math.random(),
  text,
  tone,
  points,
});

/**
 * What is still out there to collect: field markers not yet found, and mushrooms that would
 * share if asked (the guarded ones only count once the grove has been asked). The clue board
 * stays shut until both are zero: collect first, then decide.
 */
export function cluesLeft(s: Lab, run: Run) {
  // Only things a mushroom has pointed you to count: the rest aren't there to find yet.
  const markers = LEVEL4.clues.filter((c) => clueUnlocked(s, c.id) && !s.looked.includes(c.id)).length;
  const voices = CAST_RULES.filter(
    (c) => !s.readings.includes(c.id) && (s.askedAll || run.trust[c.id] >= T.shareBelow),
  ).length;
  return { markers, voices, ready: markers === 0 && voices === 0 };
}

/** ", and pointed you to a sour puddle": the thing in the hollow a mushroom's reading leads to. */
function pointer(id: CastId) {
  const c = LEVEL4.clues.find((x) => CLUE_FROM[x.id] === id);
  return c ? `, and pointed you to ${c.title.toLowerCase()} (marked in the hollow)` : "";
}

export const testsLeft = (s: Lab) => T.testBudget - s.tests.length - (s.askedAll ? 1 : 0);

export function lab(s: Lab, a: LabAction, run: Run): Lab {
  switch (a.type) {
    case "begin":
      return { ...s, phase: "gather" };
    case "tick": {
      if (s.phase === "brief" || s.phase === "end") return s;
      const next = { ...s, t: (s.t ?? 0) + a.dt };
      return labLeft(next, run.relaxed) <= 0 ? { ...next, phase: "end" } : next;
    }
    case "extend":
      return s.phase !== "brief" && s.phase !== "end" && a.ms > 0
        ? { ...s, extraMs: (s.extraMs ?? 0) + a.ms }
        : s;
    case "ask": {
      if (s.phase !== "gather" || s.readings.includes(a.id)) return s;
      const name = CAST_RULES.find((c) => c.id === a.id)!.name;
      if (run.trust[a.id] < T.shareBelow && !s.askedAll)
        return {
          ...s,
          say: { [a.id]: "I'd rather not say. Nobody listened last time." },
          feed: fb(
            `${name} doesn't trust you enough to share. Ask the whole grove what you haven't heard.`,
            "neutral",
          ),
        };
      return {
        ...s,
        readings: [...s.readings, a.id],
        points: s.points + T.l4ReadingPoints,
        shadow: { ...s.shadow, collaborate: s.shadow.collaborate + 1 },
        say: { [a.id]: READINGS[a.id].text },
        feed: fb(
          `${name} shared a reading${pointer(a.id)}. More information, from more voices, makes a better guess.`,
          "good",
          T.l4ReadingPoints,
        ),
      };
    }
    case "look": {
      // Not there yet until its mushroom has pointed you to it.
      if (s.phase !== "gather" || s.looked.includes(a.id) || !clueUnlocked(s, a.id)) return s;
      const c = LEVEL4.clues.find((x) => x.id === a.id);
      if (!c) return s;
      return {
        ...s,
        looked: [...s.looked, a.id],
        points: s.points + T.l4LookPoints,
        feed: fb(`You found ${c.title.toLowerCase()}. ${c.text}`, "good", T.l4LookPoints),
      };
    }
    case "askAll":
      if (s.askedAll || s.phase !== "gather") return s;
      return {
        ...s,
        askedAll: true,
        shadow: { ...s.shadow, collaborate: s.shadow.collaborate + 2 },
        feed: fb(
          "“Who has something we haven't heard?” Now even the guarded ones will share. It cost one test.",
          "good",
        ),
      };
    case "toPick":
      return s.phase === "gather" && cluesLeft(s, run).ready ? { ...s, phase: "pick" } : s;
    case "pick": {
      if (s.phase !== "pick") return s;
      const has = s.picked.includes(a.cause);
      if (!has && s.picked.length >= MAX_PICKS) return s;
      return { ...s, picked: has ? s.picked.filter((c) => c !== a.cause) : [...s.picked, a.cause] };
    }
    case "toTest":
      return s.phase === "pick" && s.picked.length >= 1 ? { ...s, phase: "test" } : s;
    // Your picks are final: there's no going back to choose again.
    case "rethink":
      return s;
    case "test": {
      if (s.phase !== "test" || testsLeft(s) <= 0 || s.tests.some((t) => t.cause === a.cause))
        return s;
      const found = a.cause === TRUE_CAUSE;
      const tests = [...s.tests, { cause: a.cause, size: a.size, found }];
      const shadow = {
        ...s.shadow,
        [a.size === "big" ? "command" : "collaborate"]:
          s.shadow[a.size === "big" ? "command" : "collaborate"] + 1,
      };
      if (found) {
        const pts =
          Math.max(T.l4FoundMin, T.l4FoundPoints - tests.length * T.l4FoundStep) +
          (a.size === "small" ? T.l4SmallBonus : 0);
        return {
          ...s,
          tests,
          found: true,
          phase: "end",
          points: s.points + pts,
          shadow,
          feed: fb(`${CAUSES.find((x) => x.id === a.cause)!.result} Found it.`, "good", pts),
        };
      }
      const big = a.size === "big";
      const next = {
        ...s,
        tests,
        shadow,
        bigMisses: s.bigMisses + (big ? 1 : 0),
        points: s.points - (big ? T.l4BigMissPenalty : T.l4SmallMissPenalty),
        feed: fb(
          big
            ? `${CAUSES.find((x) => x.id === a.cause)!.result} A big test on the wrong cause hurt the Heartwood. Small tests are safer.`
            : `${CAUSES.find((x) => x.id === a.cause)!.result} Ruled out, safely. That's useful too.`,
          big ? "bad" : "neutral",
          big ? -T.l4BigMissPenalty : -T.l4SmallMissPenalty,
        ),
      };
      // Out of tests, or every pick tested and none was it: the investigation is over.
      const allTested = next.picked.every((c) => next.tests.some((t) => t.cause === c));
      return testsLeft(next) <= 0 || allTested ? { ...next, phase: "end" } : next;
    }
    case "giveUp":
      return s.phase === "brief" || s.phase === "end" ? s : { ...s, phase: "end" };
  }
}

/** The clues you hold for this level: Level 1 clues plus readings gathered now. */
export function evidenceFor(s: Lab, run: Run) {
  const fromL1 = run.clues.map((id) => ({
    id,
    from: "Level 1",
    title: CAST_RULES.find((c) => c.id === id)!.clue.title,
    text: CAST_RULES.find((c) => c.id === id)!.clue.text,
    points: CLUE_POINTS[id],
  }));
  const now = s.readings.map((id) => ({
    id,
    from: "today",
    title: `${CAST_RULES.find((c) => c.id === id)!.name}'s reading`,
    text: READINGS[id].text,
    points: READINGS[id].points,
  }));
  const field = s.looked.map((id) => {
    const c = LEVEL4.clues.find((x) => x.id === id)!;
    return { id, from: "found", title: c.title, text: c.text, points: c.points };
  });
  return [...fromL1, ...now, ...field];
}

export function level4Outcome(s: Lab): LevelOutcome {
  const n = s.tests.length;
  return {
    level: 4,
    won: s.found,
    points: s.points,
    kind: "insight",
    shadow: s.shadow,
    badge: s.found && n <= 2 ? "Spore Detective" : undefined,
    summary: s.found
      ? `Found the true cause in ${n} test${n === 1 ? "" : "s"}`
      : "The true cause stayed hidden",
    skills: {
      problemSolving: Math.max(
        5,
        Math.min(
          100,
          (s.found ? 95 - (n - 1) * 12 : 30) - s.bigMisses * 10 + s.readings.length * 2,
        ),
      ),
    },
    carry: { causeFound: s.found, energy: -T.l4BigMissEnergy * s.bigMisses },
  };
}

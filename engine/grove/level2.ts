/**
 * Level 2 · Signal Roots — a warning travels through the roots to the Heartwood.
 *
 * At each mushroom you choose how to say it (plain, full of jargon, or vague). The mushroom
 * says back what it heard. You confirm it or correct it: closed-loop talk. Mushrooms that
 * don't trust you yet (from Level 1) mishear even a plain message, and don't ask. Pure rules.
 */
import type { CastId } from "./level1";
import type { LevelOutcome, Run, Shadow } from "./run";
import { T } from "./tuning";
import { shuffled, type Seed } from "./variation";

export type Phrase = "plain" | "jargon" | "vague";

/**
 * The mushrooms the warning passes through, then on to the Heartwood. This is the original
 * order; each run deals its own (`chainFor`), and the relay keeps it in `Relay.chain`.
 */
export const CHAIN: CastId[] = ["inkcap", "bracket", "puffball", "chanterelle"];

/** The order the warning travels in this run. */
export const chainFor = (seed: Seed): CastId[] => shuffled(seed, "L2.chain", CHAIN);

/** The phrasings in the order this run shows them at hop `hop` (0-based). */
export const phrasesFor = (seed: Seed, hop: number) =>
  shuffled(seed, `L2.phrase.${hop}`, PHRASES, hop);

export const PHRASES: { id: Phrase; label: string; coach: string }[] = [
  {
    id: "plain",
    label: "The rot started at the old pool. Close the pool's roots before dark.",
    coach: "Short, plain words travel well.",
  },
  {
    id: "jargon",
    label: "Initiate hydrological isolation of the primary decay vector, priority one.",
    coach: "Jargon makes people guess what you mean.",
  },
  {
    id: "vague",
    label: "There's some trouble with the water. Someone should do something soon.",
    coach: "A vague message leaves everyone to fill the gaps.",
  },
];

/**
 * What each mushroom says when the warning reaches it (`ask`, in its own voice), and what it says
 * back: what you meant, or what it got wrong.
 */
export const ECHOES: Record<CastId, { ask: string; right: string; wrong: string }> = {
  inkcap: {
    ask: "I'll write it down exactly. What did Morel see?",
    right: "So the rot began at the old pool, and we close its roots before dark?",
    wrong: "So… we close every root in the grove, right now?",
  },
  bracket: {
    ask: "If this is about the pool, I need to hear it straight. What's the warning?",
    right: "The old pool is the start of it. Its roots must be closed before night.",
    wrong: "The east roots caused this. We cut them off?",
  },
  puffball: {
    ask: "Quick, quick! What's happening? What do we do?",
    right: "Got it: the old pool, close its roots, before dark!",
    wrong: "Flood the old pool! Before dark! Yes?",
  },
  chanterelle: {
    ask: "I'm the last before the Heartwood. Tell me clearly, and I'll pass it on.",
    right: "The rot is from the old pool. Its roots get closed tonight.",
    wrong: "We have until tomorrow to look at the water. Fine.",
  },
  morel: { ask: "", right: "", wrong: "" },
};

export type Hop = {
  phrase?: Phrase;
  misheard?: boolean;
  /** You confirmed or corrected what they said back. */
  check?: "confirm" | "correct";
};

export type Relay = {
  phase: "brief" | "find" | "phrase" | "travel" | "echo" | "arrive" | "end";
  /** This run's relay order. */
  chain: CastId[];
  /** The run's seed (for the order phrasings are shown in). */
  seed: Seed;
  /** Index into `chain` of the mushroom the message is with or going to. */
  hop: number;
  /** You've heard the warning from Morel. */
  heard: boolean;
  hops: Hop[];
  /** Mistakes that travelled on unfixed. */
  distortion: number;
  points: number;
  shadow: Shadow;
  feed: { key: number; text: string; tone: "good" | "bad" | "neutral"; points?: number } | null;
  /** Trust changes for the run. */
  trust: Partial<Record<CastId, number>>;
  /** Time on the level clock, ms, and extra time a facilitator gave. */
  t: number;
  extraMs: number;
  /** The warning reached the Heartwood (false: the level ended before it did). */
  delivered: boolean;
};

export const newRelay = (run?: Pick<Run, "seed"> | null): Relay => ({
  phase: "brief",
  chain: chainFor(run?.seed),
  seed: run?.seed ?? null,
  hop: 0,
  heard: false,
  hops: CHAIN.map(() => ({})),
  distortion: 0,
  points: 0,
  shadow: { command: 0, avoid: 0, collaborate: 0 },
  feed: null,
  trust: {},
  t: 0,
  extraMs: 0,
  delivered: false,
});

export type RelayAction =
  | { type: "begin" }
  | { type: "heard" }
  | { type: "phrase"; phrase: Phrase }
  /** Step back before choosing your words: you can come back to this mushroom. */
  | { type: "leave" }
  | { type: "arrived" }
  | { type: "check"; check: "confirm" | "correct" }
  | { type: "delivered" }
  /** The level clock (T.levelSeconds); a facilitator's extra time adds to it. */
  | { type: "tick"; dt: number }
  | { type: "extend"; ms: number }
  /** End the level where it stands (the Gloom blasted the player out). */
  | { type: "end" };

/** Time left on the level clock, ms (relaxed mode has no limit). */
export const relayLeft = (s: Relay, relaxed: boolean) =>
  relaxed ? Infinity : T.levelSeconds * 1000 + s.extraMs - s.t;
const playing = (s: Relay) => s.phase !== "brief" && s.phase !== "end";

const tag = (s: Shadow, k: keyof Shadow): Shadow => ({ ...s, [k]: s[k] + 1 });

export function relay(s: Relay, a: RelayAction, run: Run): Relay {
  const id = s.chain[s.hop];
  const fb = (text: string, tone: "good" | "bad" | "neutral", points?: number) => ({
    key: Date.now() + Math.random(),
    text,
    tone,
    points,
  });
  switch (a.type) {
    case "begin":
      return { ...s, phase: "find" };
    case "tick": {
      if (!playing(s)) return s;
      const next = { ...s, t: s.t + a.dt };
      // Time's up: whatever hasn't reached the Heartwood stays unfinished.
      return relayLeft(next, run.relaxed) <= 0 ? { ...next, phase: "end" } : next;
    }
    case "extend":
      return playing(s) && a.ms > 0 ? { ...s, extraMs: s.extraMs + a.ms } : s;
    case "end":
      return playing(s) ? { ...s, phase: "end" } : s;
    case "heard":
      // At Morel: you hear the warning. At the next mushroom in the chain: you can send it.
      if (s.phase !== "find") return s;
      return s.heard ? { ...s, phase: "phrase" } : { ...s, heard: true };
    case "phrase": {
      if (s.phase !== "phrase") return s;
      const p = PHRASES.find((x) => x.id === a.phrase)!;
      // A mushroom that doesn't trust you yet doesn't ask; it guesses.
      const misheard = a.phrase !== "plain" || run.trust[id] < T.mishearBelow;
      const pts =
        a.phrase === "plain"
          ? T.l2PlainPoints
          : a.phrase === "jargon"
            ? -T.l2JargonPenalty
            : -T.l2VaguePenalty;
      const hops = s.hops.map((h, i) => (i === s.hop ? { ...h, phrase: a.phrase, misheard } : h));
      return {
        ...s,
        phase: "travel",
        hops,
        points: s.points + pts,
        shadow: tag(
          s.shadow,
          a.phrase === "plain" ? "collaborate" : a.phrase === "jargon" ? "command" : "avoid",
        ),
        feed: fb(p.coach, a.phrase === "plain" ? "good" : "bad", pts),
      };
    }
    // Once you're at a mushroom you have to send the warning: no stepping back to think again.
    case "leave":
      return s;
    case "arrived":
      return s.phase === "travel" ? { ...s, phase: "echo" } : s;
    case "check": {
      if (s.phase !== "echo") return s;
      const h = s.hops[s.hop];
      const hops = s.hops.map((x, i) => (i === s.hop ? { ...x, check: a.check } : x));
      const next = s.hop + 1 < s.chain.length ? s.hop + 1 : s.hop;
      // Walk on to the next mushroom; after the last, the warning goes to the Heartwood.
      const phase = s.hop + 1 < s.chain.length ? "find" : "arrive";
      const t = run.trust[id] ?? T.startTrust;
      if (h.misheard && a.check === "correct")
        return {
          ...s,
          hops,
          hop: next,
          phase,
          points: s.points + T.l2CatchPoints,
          shadow: tag(s.shadow, "collaborate"),
          trust: { ...s.trust, [id]: Math.min(1, t + 0.1) },
          feed: fb(
            "Good catch. Checking what they heard stopped the mistake travelling on.",
            "good",
            T.l2CatchPoints,
          ),
        };
      if (h.misheard && a.check === "confirm")
        return {
          ...s,
          hops,
          hop: next,
          phase,
          distortion: s.distortion + 1,
          points: s.points - T.l2WrongConfirmPenalty,
          shadow: tag(s.shadow, "avoid"),
          feed: fb(
            "You said yes to the wrong message. Now it travels on, changed.",
            "bad",
            -T.l2WrongConfirmPenalty,
          ),
        };
      if (!h.misheard && a.check === "confirm")
        return {
          ...s,
          hops,
          hop: next,
          phase,
          points: s.points + T.l2ConfirmPoints,
          shadow: tag(s.shadow, "collaborate"),
          trust: { ...s.trust, [id]: Math.min(1, t + 0.05) },
          feed: fb(
            "They heard it right, and you told them so. Closed loop.",
            "good",
            T.l2ConfirmPoints,
          ),
        };
      return {
        ...s,
        hops,
        hop: next,
        phase,
        points: s.points - T.l2NeedlessPenalty,
        shadow: tag(s.shadow, "command"),
        trust: { ...s.trust, [id]: Math.max(0, t - 0.05) },
        feed: fb(
          "They had it right. Correcting a right answer makes people doubt themselves.",
          "bad",
          -T.l2NeedlessPenalty,
        ),
      };
    }
    case "delivered":
      return s.phase === "arrive" ? { ...s, phase: "end", delivered: true } : s;
  }
}

export const echoOf = (s: Relay) => {
  const id = s.chain[s.hop];
  const h = s.hops[s.hop];
  return h.misheard ? ECHOES[id].wrong : ECHOES[id].right;
};

/** What reaches the Heartwood, depending on how many mistakes travelled on. */
export function arrivedText(s: Relay) {
  if (s.distortion === 0)
    return "“The rot started at the old pool. Close the pool's roots before dark.”";
  if (s.distortion === 1) return "“The rot is near some pool. Close… some roots. Soon.”";
  return "“Flood the grove tomorrow, and cut the east roots.” (Nothing like what you sent.)";
}

export function level2Outcome(s: Relay): LevelOutcome {
  const jargon = s.hops.filter((h) => h.phrase === "jargon").length;
  const vague = s.hops.filter((h) => h.phrase === "vague").length;
  const needless = s.hops.filter((h) => !h.misheard && h.check === "correct").length;
  const caught = s.hops.filter((h) => h.misheard && h.check === "correct").length;
  // Older attempts have no `delivered`: they only ended by delivering.
  const delivered = s.delivered ?? true;
  const clear = delivered && s.distortion === 0;
  const passed = s.hops.filter((h) => h.check !== undefined).length;
  return {
    level: 2,
    won: clear,
    points: s.points,
    kind: "clarity",
    shadow: s.shadow,
    badge: clear ? "Clear Signal" : undefined,
    summary: !delivered
      ? `The warning never reached the Heartwood (${passed} of ${s.chain.length} passed it on)`
      : s.distortion === 0
        ? "The warning arrived exactly as sent"
        : `${s.distortion} mistake${s.distortion === 1 ? "" : "s"} travelled to the Heartwood`,
    skills: {
      communication: Math.max(
        5,
        Math.min(
          100,
          95 -
            s.distortion * 22 -
            jargon * 10 -
            vague * 8 -
            needless * 5 +
            caught * 3 -
            (delivered ? 0 : (s.chain.length - passed) * 12),
        ),
      ),
    },
    carry: { trust: s.trust, shortcut: clear, energy: -T.l2DistortionEnergy * s.distortion },
  };
}

/** Who you need to reach next: Morel to hear the warning, then each mushroom in turn. */
export const targetOf = (s: Relay): CastId => (s.heard ? s.chain[s.hop] : "morel");

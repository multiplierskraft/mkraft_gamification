/**
 * Level 3 · Knot & Rot — two root systems fight over one pool.
 *
 * Chanterelle (east roots) and Bracket (west roots) each state a position. Behind each is a
 * need. Ask about needs and they open up; attack, split it down the middle or walk away and
 * the rot spreads faster. An accord that meets both needs untangles the knot. Pure rules.
 */
import { castRules, type CastId } from "./level1";
import type { LevelOutcome, Run, Shadow } from "./run";
import { T } from "./tuning";
import { shuffled, type Seed } from "./variation";

export type Side = "chanterelle" | "bracket";
export type Ask = "need" | "unfair" | "split" | "yourselves";

export const SIDES: Record<
  Side,
  {
    roots: string;
    position: string;
    guarded: string;
    needs: [string, string];
    hurt: string;
    /** How you put each question to this side, in your own words for them. */
    asks: Record<Ask, string>;
    /** Said once both its needs are out: the conversation can close. */
    heard: string;
  }
> = {
  chanterelle: {
    roots: "east roots",
    asks: {
      need: "What would the east roots need to be safe, and why?",
      unfair: "Taking the whole pool isn't fair to anyone else.",
      split: "Why not just take half and be done with it?",
      yourselves: "You two need to sort this out without me.",
    },
    heard: "That's all of it. Thank you for actually listening.",
    position: "The east roots need the whole pool. Now.",
    guarded: "Why should I tell you anything? Last time nobody listened.",
    needs: [
      "Our roots are cracking. We're afraid of drying out first.",
      "We were promised water last season, and it never came. We don't trust promises any more.",
    ],
    hurt: "Fine. Then the east roots will just take it.",
  },
  bracket: {
    roots: "west roots",
    asks: {
      need: "What are you afraid will happen if you share the pool?",
      unfair: "Holding on to the whole pool is selfish.",
      split: "Half each. That's the fairest thing.",
      yourselves: "This is between you and Chanterelle.",
    },
    heard: "Now you know everything. I've never said that last part out loud.",
    position: "The pool is ours. It always has been.",
    guarded: "This is between the roots. Stay out of it, Elder.",
    needs: [
      "If the pool dries, the old west roots die with it. They're the oldest in the grove.",
      "Years ago I blocked the north spring. If it ran again, we wouldn't need the pool so much.",
    ],
    hurt: "Then we'll hold the pool, whatever it costs.",
  },
};

export const ASKS: { id: Ask; label: string; coach: string; shadow: keyof Shadow }[] = [
  {
    id: "need",
    label: "What do you need, and why?",
    coach: "Asking about needs, not demands, opens people up.",
    shadow: "collaborate",
  },
  {
    id: "unfair",
    label: "That's not fair to everyone else.",
    coach: "Attacking the position makes people dig in. The rot spreads.",
    shadow: "command",
  },
  {
    id: "split",
    label: "Just split it in half.",
    coach: "A quick split skips what each side really needs.",
    shadow: "command",
  },
  {
    id: "yourselves",
    label: "Sort it out between yourselves.",
    coach: "Walking away from a conflict lets it grow.",
    shadow: "avoid",
  },
];

export type AccordId = "east" | "half" | "spring";
export const ACCORDS: { id: AccordId; label: string; needs?: { side: Side; need: number }[] }[] = [
  { id: "east", label: "The east roots take the pool. The west roots wait." },
  { id: "half", label: "Split the pool down the middle." },
  {
    id: "spring",
    label: "Reopen the north spring for the west roots, and share the pool with the east at night.",
    needs: [
      { side: "bracket", need: 1 },
      { side: "chanterelle", need: 0 },
    ],
  },
];

/** How far the rot jumps after a bad move (rot per second is T.rotPerSecond). */
const jump = (a: Ask) =>
  a === "unfair"
    ? T.rotJumpUnfair
    : a === "split"
      ? T.rotJumpSplit
      : a === "yourselves"
        ? T.rotJumpWalkAway
        : 0;

/** A question as you put it to this side. */
export const askLabel = (side: Side, ask: Ask) => SIDES[side].asks[ask] ?? ASKS.find((a) => a.id === ask)!.label;

/** The questions in the order this run shows them to this side. */
export const asksFor = (seed: Seed, side: Side) => shuffled(seed, `L3.ask.${side}`, ASKS);
/** The accords in the order this run shows them. */
export const accordsFor = (seed: Seed) => shuffled(seed, "L3.accord", ACCORDS);

export type Knot = {
  phase: "brief" | "play" | "end";
  relaxed: boolean;
  /** The run's seed (for the order questions and accords are shown in). */
  seed: Seed;
  rot: number;
  talking: Side | null;
  /** How many needs each side has shared. */
  revealed: Record<Side, number>;
  /** A guarded leader asked once already (it opens up on the next ask). */
  warmed: Record<Side, boolean>;
  trust: Record<Side, number>;
  attacks: number;
  points: number;
  shadow: Shadow;
  accord: AccordId | null;
  promiseKept: boolean;
  feed: { key: number; text: string; tone: "good" | "bad" | "neutral"; points?: number } | null;
  say: Partial<Record<Side, string>>;
  /** Sides you attacked, split or walked away from: they won't open up to you again. */
  closed?: Partial<Record<Side, boolean>>;
  /** You've asked something since this conversation began (only then can you step away). */
  spoke?: boolean;
};

export function newKnot(run: Run): Knot {
  return {
    phase: "brief",
    relaxed: run.relaxed,
    seed: run.seed ?? null,
    rot: T.rotStart,
    talking: null,
    revealed: { chanterelle: 0, bracket: 0 },
    warmed: { chanterelle: false, bracket: false },
    trust: { chanterelle: run.trust.chanterelle, bracket: run.trust.bracket },
    attacks: 0,
    points: 0,
    shadow: { command: 0, avoid: 0, collaborate: 0 },
    accord: null,
    promiseKept: false,
    feed: null,
    say: {},
  };
}

export type KnotAction =
  | { type: "begin" }
  | { type: "tick"; dt: number }
  /** A facilitator gave extra time: the rot goes back by as much as it would spread in it. */
  | { type: "extend"; ms: number }
  | { type: "talk"; side: Side }
  | { type: "leave" }
  | { type: "ask"; ask: Ask }
  /** `promise` is ignored: the reducer works it out (the client must not decide it). */
  | { type: "accord"; accord: AccordId; promise?: boolean }
  /** End the level where it stands (the Gloom blasted the player out). */
  | { type: "end" };

/** Time left before the rot reaches the pool, ms, at the pace it spreads now. */
export const rotLeft = (s: Knot) =>
  ((100 - s.rot) / (T.rotPerSecond * (s.relaxed ? T.relaxedPace : 1))) * 1000;

export const canAccord = (s: Knot) => s.revealed.chanterelle > 0 && s.revealed.bracket > 0;
export const accordOpen = (s: Knot, a: (typeof ACCORDS)[number]) =>
  (a.needs ?? []).every((n) => s.revealed[n.side] > n.need);

const fb = (text: string, tone: "good" | "bad" | "neutral", points?: number) => ({
  key: Date.now() + Math.random(),
  text,
  tone,
  points,
});

export function knot(s: Knot, a: KnotAction): Knot {
  switch (a.type) {
    case "begin":
      return { ...s, phase: "play" };
    case "tick": {
      if (s.phase !== "play") return s;
      const rot = s.rot + (a.dt / 1000) * T.rotPerSecond * (s.relaxed ? T.relaxedPace : 1);
      return rot >= 100 ? { ...s, rot: 100, phase: "end", talking: null } : { ...s, rot };
    }
    case "extend": {
      if (s.phase !== "play" || a.ms <= 0) return s;
      const back = (a.ms / 1000) * T.rotPerSecond * (s.relaxed ? T.relaxedPace : 1);
      return { ...s, rot: Math.max(0, s.rot - back) };
    }
    case "talk":
      return s.phase === "play" && !s.talking
        ? { ...s, talking: a.side, spoke: false, say: { [a.side]: SIDES[a.side].position } }
        : s;
    // Once you've said something: a conversation can't be walked out of before you answer.
    case "leave":
      return s.talking && s.spoke ? { ...s, talking: null } : s;
    case "end":
      return s.phase === "play" ? { ...s, phase: "end", talking: null } : s;
    case "ask": {
      const side = s.talking;
      if (!side || s.phase !== "play") return s;
      const ask = ASKS.find((x) => x.id === a.ask)!;
      const shadow = { ...s.shadow, [ask.shadow]: s.shadow[ask.shadow] + 1 };
      s = { ...s, spoke: true };
      // Hurt once, it stays shut: no question will open it up again.
      if (s.closed?.[side])
        return {
          ...s,
          shadow,
          say: { [side]: SIDES[side].hurt },
          feed: fb(`${castRules(side).name} won't open up to you again.`, "neutral"),
        };
      if (a.ask === "need") {
        if (s.revealed[side] >= 2)
          return { ...s, shadow, feed: fb("They've told you everything they need.", "neutral") };
        // Low trust: the first ask only warms them up.
        if (s.trust[side] < T.guardedBelow && !s.warmed[side])
          return {
            ...s,
            shadow,
            warmed: { ...s.warmed, [side]: true },
            trust: { ...s.trust, [side]: s.trust[side] + 0.15 },
            say: { [side]: SIDES[side].guarded },
            feed: fb("They don't trust you yet. Ask again — they're listening.", "neutral"),
          };
        const n = s.revealed[side];
        return {
          ...s,
          shadow,
          revealed: { ...s.revealed, [side]: n + 1 },
          trust: { ...s.trust, [side]: Math.min(1, s.trust[side] + 0.1) },
          points: s.points + T.l3NeedPoints,
          say: { [side]: SIDES[side].needs[n] },
          feed: fb(`${ask.coach}`, "good", T.l3NeedPoints),
        };
      }
      return {
        ...s,
        shadow,
        rot: Math.min(100, s.rot + jump(a.ask)),
        closed: { ...s.closed, [side]: true },
        attacks: s.attacks + (a.ask === "unfair" ? 1 : 0),
        trust: { ...s.trust, [side]: Math.max(0, s.trust[side] - 0.2) },
        points: s.points - T.l3BadPenalty,
        say: { [side]: SIDES[side].hurt },
        feed: fb(ask.coach, "bad", -T.l3BadPenalty),
      };
    }
    case "accord": {
      if (s.phase !== "play" || !canAccord(s)) return s;
      const chosen = ACCORDS.find((x) => x.id === a.accord);
      if (!chosen || !accordOpen(s, chosen)) return s;
      // Promise kept: Chanterelle's second need (the broken promise) was heard too.
      const promise = a.accord === "spring" && s.revealed.chanterelle >= 2;
      const pts =
        a.accord === "spring"
          ? T.l3SpringPoints + (promise ? T.l3PromiseBonus : 0)
          : a.accord === "half"
            ? T.l3HalfPoints
            : T.l3EastPoints;
      const shadow =
        a.accord === "spring"
          ? { ...s.shadow, collaborate: s.shadow.collaborate + 2 }
          : { ...s.shadow, command: s.shadow.command + 1 };
      return {
        ...s,
        phase: "end",
        talking: null,
        accord: a.accord,
        promiseKept: promise,
        points: s.points + pts,
        shadow,
        trust:
          a.accord === "east"
            ? { ...s.trust, bracket: Math.max(0, s.trust.bracket - 0.2) }
            : a.accord === "spring"
              ? {
                  chanterelle: Math.min(1, s.trust.chanterelle + 0.15),
                  bracket: Math.min(1, s.trust.bracket + 0.15),
                }
              : s.trust,
      };
    }
  }
}

export function level3Outcome(s: Knot): LevelOutcome {
  const full = s.accord === "spring";
  const result: "full" | "partial" | "none" = full ? "full" : s.accord ? "partial" : "none";
  const revealedAll = s.revealed.chanterelle + s.revealed.bracket;
  const skill = full
    ? 82 + (s.promiseKept ? 8 : 0) + revealedAll * 2 - s.attacks * 15
    : s.accord
      ? 50 + revealedAll * 3 - s.attacks * 10
      : 20 + revealedAll * 4 - s.attacks * 5;
  const trust: Partial<Record<CastId, number>> = {
    chanterelle: s.trust.chanterelle,
    bracket: s.trust.bracket,
  };
  return {
    level: 3,
    won: full,
    points: s.points,
    kind: "resolution",
    shadow: s.shadow,
    badge: full && s.attacks === 0 ? "Knot Untangler" : undefined,
    summary: full
      ? "An accord that met both sides' needs"
      : s.accord
        ? "A deal, but the real needs were left out"
        : s.rot >= 100
          ? "The rot reached the pool"
          : "The level ended before the two sides agreed",
    skills: { conflict: Math.max(5, Math.min(100, Math.round(skill))) },
    carry: {
      trust,
      accord: result,
      energy: -T.l3AttackEnergy * s.attacks - (result === "none" ? T.l3NoAccordEnergy : 0),
    },
  };
}

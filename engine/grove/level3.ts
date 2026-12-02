/**
 * Level 3 · Knot & Rot — two root systems fight over one pool.
 *
 * Chanterelle (east roots) and Bracket (west roots) each state a position. Behind each are two
 * needs, reached one stage at a time: ask the curious question and the side shares a need. Each
 * stage has two sets of wordings: a wrong answer in Set A (a challenge, a rushed split, or walking
 * away) makes the rot jump and brings Set B; a wrong answer in Set B closes that side for good.
 * A side that doesn't trust you yet first needs a trust-building question, and a wrong answer
 * there closes it straight away.
 *
 * Before the accord, an understanding check: what's under the two demands? Then an accord that
 * meets both needs untangles the knot. Pure rules.
 */
import { castRules, type CastId } from "./level1";
import type { LevelOutcome, Run, Shadow } from "./run";
import { T } from "./tuning";
import { shuffled, type Seed } from "./variation";

export type Side = "chanterelle" | "bracket";
/**
 * The four kinds of answer. `need` is the right one (curious about what's underneath); the
 * three wrong ones are CHALLENGE (`unfair`), RUSH (`split`) and AVOID (`yourselves`).
 */
export type Ask = "need" | "unfair" | "split" | "yourselves";
export type AskSet = Record<Ask, string>;

/** One stage of a side's conversation: what it's for, and two sets of wordings (B after a wrong answer in A). */
export type Stage = { goal: string; a: AskSet; b: AskSet };

export const SIDES: Record<
  Side,
  {
    roots: string;
    position: string;
    /** What it says when it doesn't trust you yet. */
    guarded: string;
    /** The guarded opening: one trust-building question (only when trust is low). */
    trust: AskSet;
    /** Said once the guarded opening went right. */
    opened: string;
    /** Said after a wrong answer in Set A: one more chance. */
    bristle: string;
    needs: [string, string];
    /** The two stages, one per need, in order. */
    stages: [Stage, Stage];
    hurt: string;
    /** Said once both its needs are out: the conversation can close. */
    heard: string;
  }
> = {
  chanterelle: {
    roots: "east roots",
    position: "The east roots need the whole pool. Now.",
    guarded: "Why should I tell you anything? Last time nobody listened.",
    trust: {
      need: "What would help you trust that the east roots will not be forgotten?",
      unfair: "Why should I trust someone demanding the whole pool?",
      split: "Can I promise a fair share so we can move on?",
      yourselves: "Can we come back after you calm down?",
    },
    opened: "…Being remembered. That's all we ever wanted. All right, Elder. Ask me.",
    bristle: "That's not what I said. Are you even listening?",
    needs: [
      "Our roots are cracking. We're afraid of drying out first.",
      "We were promised water last season, and it never came. We don't trust promises any more.",
    ],
    stages: [
      {
        goal: "Learn why the east roots need water now.",
        a: {
          need: "What is happening to the east roots that makes water urgent today?",
          unfair: "Why should the east roots get the whole pool when others need it too?",
          split: "Could we split the pool evenly now and stop debating?",
          yourselves: "Can you and Bracket settle this without me?",
        },
        b: {
          need: "What are you seeing in the east roots that makes you fear they will not last?",
          unfair: "Do you really believe only your roots deserve water?",
          split: "What if each side gets half so we can move on?",
          yourselves: "Why not let the two root groups work this out alone?",
        },
      },
      {
        goal: "Learn why trust is fragile.",
        a: {
          need: "What happened to the water promised last season?",
          unfair: "Why are you still holding one old promise against everyone?",
          split: "Would a new equal split make last season irrelevant?",
          yourselves: "Can we leave last season out and talk only about today?",
        },
        b: {
          need: "How did last season's missed water delivery affect your trust now?",
          unfair: "If it was last season, why bring it up now?",
          split: "Could you accept half the pool and forget the old promise?",
          yourselves: "Can we skip the history and finish this quickly?",
        },
      },
    ],
    hurt: "Fine. Then the east roots will just take it.",
    heard: "That's all of it. Thank you for actually listening.",
  },
  bracket: {
    roots: "west roots",
    position: "The pool is ours. It always has been.",
    guarded: "This is between the roots. Stay out of it, Elder.",
    trust: {
      need: "What would help you talk about the pool without losing the west roots' history?",
      unfair: "Why should anyone listen when you claim the whole pool?",
      split: "Can I guarantee you half the water right now?",
      yourselves: "Can you two work this out without involving me?",
    },
    opened: "…The history matters. If you'll keep it in mind, I'll talk.",
    bristle: "You're not hearing me, Elder. Try again.",
    needs: [
      "If the pool dries, the old west roots die with it. They're the oldest in the grove.",
      "Years ago I blocked the north spring. If it ran again, we wouldn't need the pool so much.",
    ],
    stages: [
      {
        goal: "Learn what the west roots fear losing.",
        a: {
          need: "What are you afraid the west roots could lose if the pool is shared?",
          unfair: "You say the pool is yours. Why should the east roots accept that?",
          split: "Would giving each side half be fair enough?",
          yourselves: "Could Chanterelle and you settle the pool dispute yourselves?",
        },
        b: {
          need: "If the pool ran low, what would happen to the oldest west roots?",
          unfair: "How can you claim the pool when the east roots need it too?",
          split: "What if I set a fixed half share for each side?",
          yourselves: "Can you handle this with the east roots without me?",
        },
      },
      {
        goal: "Learn what happened to the north spring.",
        a: {
          need: "You mentioned the north spring. What happened to it?",
          unfair: "Why did you block the spring and put the grove at risk?",
          split: "Could we divide the pool instead of reopening the spring?",
          yourselves: "Can we ignore the old spring and talk only about the pool?",
        },
        b: {
          need: "What led you to close the north spring, and what could change if it flowed again?",
          unfair: "How could you have sabotaged the grove like that?",
          split: "Would a half share be simpler than fixing the spring?",
          yourselves: "Should we leave the spring history out of this decision?",
        },
      },
    ],
    hurt: "Then we'll hold the pool, whatever it costs.",
    heard: "Now you know everything. I've never said that last part out loud.",
  },
};

/** The kinds of answer: what each does, and how it reads in the decision log. */
export const ASKS: { id: Ask; label: string; coach: string; shadow: keyof Shadow }[] = [
  {
    id: "need",
    label: "Curious: ask about the need underneath",
    coach: "Asking about needs, not demands, opens people up.",
    shadow: "collaborate",
  },
  {
    id: "unfair",
    label: "Challenge the demand",
    coach: "Challenging the demand makes people dig in. The rot spreads.",
    shadow: "command",
  },
  {
    id: "split",
    label: "Rush to a split",
    coach: "Rushing to a split skips what each side really needs.",
    shadow: "command",
  },
  {
    id: "yourselves",
    label: "Avoid: leave them to it",
    coach: "Walking away from a conflict lets it grow.",
    shadow: "avoid",
  },
];

/** The coaching after the guarded opening went right. */
export const TRUST_COACH = { text: "Asking what would help them trust you lowers their guard." };

/** Before the accord: do you see what's under the two demands? One try. */
export type CheckId = "needs" | "positions";
export const CHECK: {
  prompt: string;
  options: { id: CheckId; label: string; coach: string }[];
} = {
  prompt: "What is underneath the two demands?",
  options: [
    {
      id: "needs",
      label: "The east roots fear drying out; the west roots can reopen the north spring.",
      coach: "You looked past the demands to the needs. That's where a deal lives.",
    },
    {
      id: "positions",
      label: "One side wants the whole pool; the other says it owns the pool.",
      coach: "Those are the demands, not what's under them. A deal built on demands leaves needs unmet.",
    },
  ],
};
/** The check's answers in the order this run shows them. */
export const checkFor = (seed: Seed) => shuffled(seed, "L3.check", CHECK.options);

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

/** How far the rot jumps after a wrong answer (rot per second is T.rotPerSecond). */
const jump = (a: Ask) =>
  a === "unfair"
    ? T.rotJumpUnfair
    : a === "split"
      ? T.rotJumpSplit
      : a === "yourselves"
        ? T.rotJumpWalkAway
        : 0;

const ASK_IDS: Ask[] = ["need", "unfair", "split", "yourselves"];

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
  /** The guarded opening went right: this side will talk now. */
  warmed: Record<Side, boolean>;
  trust: Record<Side, number>;
  attacks: number;
  points: number;
  shadow: Shadow;
  accord: AccordId | null;
  promiseKept: boolean;
  feed: { key: number; text: string; tone: "good" | "bad" | "neutral"; points?: number } | null;
  say: Partial<Record<Side, string>>;
  /** Sides that closed off (a wrong answer in Set B, or in the guarded opening): no more questions. */
  closed?: Partial<Record<Side, boolean>>;
  /** A wrong answer in this stage's Set A: the side's next question comes from Set B. */
  setB?: Partial<Record<Side, boolean>>;
  /** The understanding check, once answered. */
  understood?: CheckId;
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

/** This side doesn't trust you yet: it needs the guarded opening first. */
export const isGuarded = (s: Knot, side: Side) =>
  s.trust[side] < T.guardedBelow && !s.warmed[side] && s.revealed[side] === 0;

/** What you can ask this side right now: the guarded opening, or a stage's Set A or B. */
export type Asking = {
  stage: "trust" | 0 | 1;
  set: "a" | "b";
  /** What this question is for, or null for the guarded opening. */
  goal: string | null;
  /** The four answers, in the order this run shows them. */
  options: { id: Ask; text: string }[];
};

/** The question in front of you with this side, or null when it's closed or has told you everything. */
export function askingOf(s: Knot, side: Side): Asking | null {
  if (s.closed?.[side] || s.revealed[side] >= 2) return null;
  const sd = SIDES[side];
  if (isGuarded(s, side))
    return {
      stage: "trust",
      set: "a",
      goal: null,
      options: shuffled(s.seed, `L3.trust.${side}`, ASK_IDS).map((id) => ({ id, text: sd.trust[id] })),
    };
  const n = s.revealed[side] as 0 | 1;
  const set = s.setB?.[side] ? "b" : "a";
  const words = sd.stages[n][set];
  return {
    stage: n,
    set,
    goal: sd.stages[n].goal,
    options: shuffled(s.seed, `L3.ask.${side}.${n}.${set}`, ASK_IDS).map((id) => ({ id, text: words[id] })),
  };
}

/** An answer's words as they were shown with this side, right now. */
export const askLabel = (s: Knot, side: Side, ask: Ask) =>
  askingOf(s, side)?.options.find((o) => o.id === ask)?.text ?? ASKS.find((a) => a.id === ask)!.label;

export type KnotAction =
  | { type: "begin" }
  | { type: "tick"; dt: number }
  /** A facilitator gave extra time: the rot goes back by as much as it would spread in it. */
  | { type: "extend"; ms: number }
  | { type: "talk"; side: Side }
  | { type: "leave" }
  | { type: "ask"; ask: Ask }
  /** The understanding check, before the accord. */
  | { type: "understand"; answer: CheckId }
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
        ? {
            ...s,
            talking: a.side,
            spoke: false,
            say: { [a.side]: isGuarded(s, a.side) ? SIDES[a.side].guarded : SIDES[a.side].position },
          }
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
      // Closed once, it stays shut: no question will open it up again.
      if (s.closed?.[side])
        return {
          ...s,
          shadow,
          say: { [side]: SIDES[side].hurt },
          feed: fb(`${castRules(side).name} won't open up to you again.`, "neutral"),
        };
      const q = askingOf(s, side);
      if (!q) return { ...s, shadow, feed: fb("They've told you everything they need.", "neutral") };
      // A wrong answer that closes the side for good.
      const close = (): Knot => ({
        ...s,
        shadow,
        rot: Math.min(100, s.rot + jump(a.ask)),
        closed: { ...s.closed, [side]: true },
        attacks: s.attacks + (a.ask === "unfair" ? 1 : 0),
        trust: { ...s.trust, [side]: Math.max(0, s.trust[side] - 0.2) },
        points: s.points - T.l3BadPenalty,
        say: { [side]: SIDES[side].hurt },
        feed: fb(`${ask.coach} ${castRules(side).name} has closed off for good.`, "bad", -T.l3BadPenalty),
      });
      // The guarded opening: right, and it will talk; wrong, and it closes straight away.
      if (q.stage === "trust") {
        if (a.ask !== "need") return close();
        return {
          ...s,
          shadow,
          warmed: { ...s.warmed, [side]: true },
          trust: { ...s.trust, [side]: Math.min(1, s.trust[side] + 0.15) },
          say: { [side]: SIDES[side].opened },
          feed: fb(TRUST_COACH.text, "good"),
        };
      }
      if (a.ask === "need") {
        const n = s.revealed[side];
        return {
          ...s,
          shadow,
          revealed: { ...s.revealed, [side]: n + 1 },
          setB: { ...s.setB, [side]: false },
          trust: { ...s.trust, [side]: Math.min(1, s.trust[side] + 0.1) },
          points: s.points + T.l3NeedPoints,
          say: { [side]: SIDES[side].needs[n] },
          feed: fb(ask.coach, "good", T.l3NeedPoints),
        };
      }
      // Set B already: this was the last chance.
      if (q.set === "b") return close();
      // Set A: the rot jumps, and the side gives you one more chance (Set B).
      return {
        ...s,
        shadow,
        rot: Math.min(100, s.rot + jump(a.ask)),
        setB: { ...s.setB, [side]: true },
        attacks: s.attacks + (a.ask === "unfair" ? 1 : 0),
        points: s.points - T.l3BadPenalty,
        say: { [side]: SIDES[side].bristle },
        feed: fb(`${ask.coach} One more wrong step and ${castRules(side).name} closes off.`, "bad", -T.l3BadPenalty),
      };
    }
    case "understand": {
      if (s.phase !== "play" || s.talking || s.understood || !canAccord(s)) return s;
      const c = CHECK.options.find((x) => x.id === a.answer);
      if (!c) return s;
      const right = c.id === "needs";
      return {
        ...s,
        understood: c.id,
        points: s.points + (right ? T.l3NeedPoints : -T.l3BadPenalty),
        shadow: right ? { ...s.shadow, collaborate: s.shadow.collaborate + 1 } : s.shadow,
        feed: fb(c.coach, right ? "good" : "bad", right ? T.l3NeedPoints : -T.l3BadPenalty),
      };
    }
    case "accord": {
      // The accord comes after the understanding check.
      if (s.phase !== "play" || !canAccord(s) || !s.understood) return s;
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
        // What you proposed, for the end card (neutral: the points are in the results).
        feed: fb(`You proposed: “${chosen.label}”`, "neutral"),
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
  const check = s.understood === "needs" ? 4 : s.understood ? -6 : 0;
  const skill =
    (full
      ? 82 + (s.promiseKept ? 8 : 0) + revealedAll * 2 - s.attacks * 15
      : s.accord
        ? 50 + revealedAll * 3 - s.attacks * 10
        : 20 + revealedAll * 4 - s.attacks * 5) + check;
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

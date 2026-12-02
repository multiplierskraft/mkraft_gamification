/**
 * Level 1 · Safe Soil — the grove council.
 *
 * Five mushrooms each know something the grove needs. You invite each one to speak and
 * choose how to answer. Curiosity makes them glow and share a clue; judging, dismissing or
 * taking over makes them go quiet for a while. Loud mushrooms talk over quiet ones unless
 * you make room. Pure rules: no React, no three.js.
 */
import type { LevelOutcome } from "./run";
import { T } from "./tuning";
import { shuffled, type Seed } from "./variation";

export type CastId = "morel" | "inkcap" | "puffball" | "chanterelle" | "bracket";
export type ReplyId = "more" | "why" | "risky" | "notnow" | "gotit";
export type Status = "dim" | "sharing" | "glowing" | "silenced";
export type Tone = "good" | "bad" | "neutral";

export type CastRules = {
  id: CastId;
  name: string;
  voice: "quiet" | "loud";
  /** The risky thing they say when invited. */
  idea: string;
  /** What they add once they feel safe. */
  thanks: string;
  /** What they say when shut down. */
  hurt: string;
  /** Loud ones only: how they cut in on a quiet one. */
  interrupt?: string;
  clue: { title: string; text: string };
  /** How the Elder's replies are worded to this mushroom (so no two conversations sound alike). */
  asks: Record<ReplyId, string>;
  /** What it says when you're curious: the "more" or "why" it was asked for. */
  answers: { more: string; why: string };
};

export const CAST_RULES: CastRules[] = [
  {
    id: "morel",
    name: "Morel",
    voice: "quiet",
    idea: "Maybe the rot isn't from the dry weather… I think it started at the old pool.",
    thanks: "Thank you. Nobody ever asked me before.",
    hurt: "…Never mind. Forget I said anything.",
    clue: { title: "Where it began", text: "The rot started near the old west pool." },
    asks: {
      more: "What did you notice at the old pool?",
      why: "What makes you think it started there?",
      risky: "That sounds like a long shot.",
      notnow: "Let's park that for now.",
      gotit: "Thanks. I'll look into the pool myself.",
    },
    answers: {
      more: "The water there stopped moving last spring. That's when the first grey spots appeared.",
      why: "I pass it every night. The rot is thickest right at the pool's edge, and thins out from there.",
    },
  },
  {
    id: "inkcap",
    name: "Inkcap",
    voice: "quiet",
    idea: "I counted the spores every night. The numbers don't match what everyone says.",
    thanks: "The count is highest in the north, not the east. I wrote it all down.",
    hurt: "…Okay. I'll keep my numbers to myself.",
    clue: { title: "Spore count", text: "Highest on the north roots, not the east." },
    asks: {
      more: "Can you walk me through your numbers?",
      why: "What doesn't match what everyone says?",
      risky: "Are you sure your counts are right?",
      notnow: "Can we come back to the numbers later?",
      gotit: "Leave the counting to me from now on.",
    },
    answers: {
      more: "I count the same patch at the same hour every night. The numbers climb on one side only.",
      why: "Everyone blames the east roots. But the east counts are low. It's the other side that's high.",
    },
  },
  {
    id: "bracket",
    name: "Bracket",
    voice: "quiet",
    idea: "Long ago, we blocked the north spring. Maybe… that was a mistake.",
    thanks: "It was my idea to block it. I've been ashamed to say so.",
    hurt: "…I knew I should have stayed quiet.",
    clue: { title: "Old water", text: "The north spring once fed the whole grove." },
    asks: {
      more: "Go on. What happened with the spring?",
      why: "Why do you think it was a mistake?",
      risky: "Then blocking it was a bad call.",
      notnow: "We'll talk about the spring another day.",
      gotit: "Don't worry about the spring. I'll deal with it.",
    },
    answers: {
      more: "We piled stones in the channel to keep our pool full. It worked, for a season or two.",
      why: "Since we blocked it, the old pool never moves. Water that never moves goes sour.",
    },
  },
  {
    id: "puffball",
    name: "Puffball",
    voice: "loud",
    idea: "The grove is sick because it's dry! Let's pour water on everything, today!",
    thanks:
      "…Honestly? I'm scared, so I want to act fast. The nights are colder too — maybe that's hurting us.",
    hurt: "Fine. I'll do it my way.",
    interrupt: "Pfft! The pool? Next idea, please!",
    clue: {
      title: "Cold nights",
      text: "Nights are two degrees colder than last season. Puffball wonders if that's the cause.",
    },
    asks: {
      more: "What's behind the hurry?",
      why: "What makes you sure it's the dry weather?",
      risky: "That's reckless.",
      notnow: "Calm down. We'll get there.",
      gotit: "Leave the plan to me.",
    },
    answers: {
      more: "Every day we wait, more roots go grey. I can't just stand still and watch.",
      why: "It hasn't rained in weeks… though, now you ask, the rot spread in the wet weeks too.",
    },
  },
  {
    id: "chanterelle",
    name: "Chanterelle",
    voice: "loud",
    idea: "The east roots need all the water. That's just a fact.",
    thanks: "…Our roots are cracking. We're afraid of drying out.",
    hurt: "Then don't expect the east roots to help you.",
    interrupt: "We don't have time for guesses!",
    clue: { title: "Cracked roots", text: "East roots split where the water dried up." },
    asks: {
      more: "What's happening to the east roots?",
      why: "What makes you say it's a fact?",
      risky: "That's a bit selfish, isn't it?",
      notnow: "The east can wait its turn.",
      gotit: "I know what the east needs. Leave it with me.",
    },
    answers: {
      more: "They're splitting where the water used to be. You can hear them crack at night.",
      why: "We've had the least water all season. Nobody else has felt it like we have.",
    },
  },
];

export const castRules = (id: CastId) => CAST_RULES.find((c) => c.id === id)!;

export const REPLIES: {
  id: ReplyId;
  label: string;
  /** What the Elder actually says. */
  line: string;
  good: boolean;
  coach: string;
}[] = [
  {
    id: "more",
    label: "Tell me more",
    line: "I'd love to hear the rest of it. Go on.",
    good: true,
    coach: "Asking for more tells them the idea is welcome.",
  },
  {
    id: "why",
    label: "What made you think that?",
    line: "I'm curious. What did you see that made you think so?",
    good: true,
    coach: "Being curious about their reasons makes it safe to explain.",
  },
  {
    id: "risky",
    label: "That's risky",
    line: "Hmm. That sounds risky to me.",
    good: false,
    coach: "Judging the idea first tells them it wasn't safe to say.",
  },
  {
    id: "notnow",
    label: "Not now",
    line: "Let's come back to that later.",
    good: false,
    coach: "Putting it off tells them their voice can wait.",
  },
  {
    id: "gotit",
    label: "I've got it",
    line: "Thanks. I'll take it from here.",
    good: false,
    coach: "Taking over tells them you didn't really need them.",
  },
];

/** The council clock (six minutes by default); relaxed mode has no limit. */
export const councilMs = () => T.councilSeconds * 1000;

/** The replies in the order this run shows them to this mushroom. */
export const repliesFor = (seed: Seed, id: CastId) => shuffled(seed, `L1.reply.${id}`, REPLIES);
const SAY_MS = 4500;

export type Member = {
  status: Status;
  silencedAt?: number;
  /** Still on its first try: never shut down. */
  firstTry: boolean;
  /** A loud one already cut in on this quiet one. */
  interrupted?: boolean;
};

/**
 * A conversation: cut in on by a loud one, waiting for your reply, or (after a curious reply)
 * the mushroom answering, until you close the conversation.
 */
export type Talk = { id: CastId; step: "interrupted" | "reply" | "answered"; by?: CastId; reply?: ReplyId };

/** The words of a reply as said to this mushroom. */
export const replyLabel = (id: CastId, r: ReplyId) => castRules(id).asks[r] ?? REPLIES.find((x) => x.id === r)!.label;

export type FeedItem = { key: number; text: string; tone: Tone; points?: number };

export type Council = {
  phase: "brief" | "play" | "end";
  relaxed: boolean;
  /** When this council began (wall clock): the run's id in the profile. */
  startedAt: number;
  /** The run's seed: which loud one cuts in first, and the order of the replies. */
  seed: Seed;
  /** Extra time a facilitator gave, in ms: added to the council clock. */
  extraMs: number;
  /** Time spent in the council, in ms. */
  t: number;
  members: Record<CastId, Member>;
  talk: Talk | null;
  points: number;
  dims: number;
  waits: number;
  overruled: number;
  replies: Record<ReplyId, number>;
  feed: FeedItem | null;
  say: Partial<Record<CastId, { text: string; until: number }>>;
  /** all: every voice shared. settled: everyone has had their turn, some shut down. time: the clock. early: ended by the Gloom. */
  endReason?: "all" | "time" | "early" | "settled";
};

export type Action =
  | { type: "start"; relaxed: boolean; at: number; seed?: Seed }
  | { type: "tick"; dt: number }
  /** A facilitator gave extra time. */
  | { type: "extend"; ms: number }
  | { type: "invite"; id: CastId }
  /** Step away before answering: no answer given, the mushroom waits for you to come back. */
  | { type: "leave" }
  | { type: "interrupt"; choice: "wait" | "let" }
  | { type: "reply"; reply: ReplyId }
  /** End the council where it stands (the Gloom blasted the player out). */
  | { type: "end" }
  | { type: "restart" };

export function newCouncil(): Council {
  return {
    phase: "brief",
    relaxed: false,
    startedAt: 0,
    seed: null,
    extraMs: 0,
    t: 0,
    members: Object.fromEntries(
      CAST_RULES.map((c) => [c.id, { status: "dim", firstTry: true }]),
    ) as Record<CastId, Member>,
    talk: null,
    points: 0,
    dims: 0,
    waits: 0,
    overruled: 0,
    replies: { more: 0, why: 0, risky: 0, notnow: 0, gotit: 0 },
    feed: null,
    say: {},
  };
}

const feed = (s: Council, text: string, tone: Tone, points?: number): FeedItem => ({
  key: s.t + Math.random(),
  text,
  tone,
  points,
});

const setMember = (s: Council, id: CastId, m: Partial<Member>) => ({
  ...s.members,
  [id]: { ...s.members[id], ...m },
});

const glowingCount = (s: Council) =>
  CAST_RULES.filter((c) => s.members[c.id].status === "glowing").length;

/**
 * The council is over once every mushroom has had its turn: each one either shared or was shut
 * down (and a shut-down one stays silent). Mushrooms still hiding or not yet invited keep it open.
 */
function settle(s: Council): Council {
  if (s.talk) return s;
  const left = CAST_RULES.some((c) => s.members[c.id].status !== "glowing" && s.members[c.id].status !== "silenced");
  if (left) return s;
  return { ...s, phase: "end", endReason: glowingCount(s) === CAST_RULES.length ? "all" : "settled" };
}

export function council(s: Council, a: Action): Council {
  switch (a.type) {
    case "restart":
      return newCouncil();

    case "start":
      return {
        ...newCouncil(),
        phase: "play",
        relaxed: a.relaxed,
        startedAt: a.at,
        seed: a.seed ?? null,
      };

    case "tick": {
      if (s.phase !== "play") return s;
      const t = s.t + a.dt;
      // A shut-down mushroom stays silent for the rest of the council: there's no second try.
      if (!s.relaxed && t >= councilMs() + s.extraMs && !s.talk)
        return { ...s, t, phase: "end", endReason: "time" };
      return { ...s, t };
    }

    case "extend":
      return s.phase === "play" && a.ms > 0 ? { ...s, extraMs: s.extraMs + a.ms } : s;

    case "end":
      return s.phase === "play"
        ? { ...s, talk: null, phase: "end", endReason: glowingCount(s) === CAST_RULES.length ? "all" : "early" }
        : s;

    case "leave": {
      const talk = s.talk;
      if (!talk) return s;
      // Only after it answered: once a conversation starts, you have to answer.
      if (talk.step !== "answered") return s;
      return settle({ ...s, talk: null });
    }

    case "invite": {
      if (s.phase !== "play" || s.talk) return s;
      const m = s.members[a.id];
      if (m.status !== "dim") return s;
      const rules = castRules(a.id);
      // A loud one who hasn't been heard yet cuts in, once per quiet mushroom.
      const loud =
        rules.voice === "quiet" && !m.interrupted
          ? shuffled(s.seed, "L1.loud", CAST_RULES).find(
              // (A loud one you shut down is sulking, and doesn't cut in.)
              (c) => c.voice === "loud" && s.members[c.id].status !== "glowing" && s.members[c.id].status !== "silenced",
            )
          : undefined;
      return {
        ...s,
        members: setMember(s, a.id, { status: "sharing", interrupted: m.interrupted || !!loud }),
        talk: loud ? { id: a.id, step: "interrupted", by: loud.id } : { id: a.id, step: "reply" },
        say: {},
      };
    }

    case "interrupt": {
      const talk = s.talk;
      if (!talk || talk.step !== "interrupted" || !talk.by) return s;
      const who = castRules(talk.id).name;
      const loud = castRules(talk.by).name;
      if (a.choice === "wait") {
        return {
          ...s,
          talk: { id: talk.id, step: "reply" },
          waits: s.waits + 1,
          points: s.points + T.l1WaitPoints,
          feed: feed(s, `You asked ${loud} to wait, so ${who} can finish.`, "good", T.l1WaitPoints),
          say: { [talk.by]: { text: "Oh. Sure, go on.", until: s.t + SAY_MS } },
        };
      }
      return settle({
        ...s,
        talk: null,
        members: setMember(s, talk.id, { status: "silenced", silencedAt: s.t, firstTry: false }),
        overruled: s.overruled + 1,
        dims: s.dims + 1,
        points: s.points - T.l1ShutDownPenalty,
        feed: feed(s, `${loud} talked over ${who}, and ${who} went quiet.`, "bad", -T.l1ShutDownPenalty),
        say: { [talk.id]: { text: castRules(talk.id).hurt, until: s.t + SAY_MS } },
      });
    }

    case "reply": {
      const talk = s.talk;
      if (!talk || talk.step !== "reply") return s;
      const r = REPLIES.find((x) => x.id === a.reply)!;
      const rules = castRules(talk.id);
      const m = s.members[talk.id];
      const replies = { ...s.replies, [r.id]: s.replies[r.id] + 1 };
      if (r.good) {
        const gain = m.firstTry ? T.l1FirstTryPoints : T.l1RetryPoints;
        // It answers what you asked, and the conversation stays open until you close it.
        return {
          ...s,
          talk: { id: talk.id, step: "answered", reply: r.id },
          replies,
          members: setMember(s, talk.id, { status: "glowing" }),
          points: s.points + gain,
          feed: feed(s, `${rules.name} glows. ${r.coach}`, "good", gain),
          say: { [talk.id]: { text: rules.thanks, until: s.t + SAY_MS + 1500 } },
        };
      }
      return settle({
        ...s,
        talk: null,
        replies,
        members: setMember(s, talk.id, { status: "silenced", silencedAt: s.t, firstTry: false }),
        dims: s.dims + 1,
        points: s.points - T.l1ShutDownPenalty,
        feed: feed(s, `${rules.name} went quiet. ${r.coach}`, "bad", -T.l1ShutDownPenalty),
        say: { [talk.id]: { text: rules.hurt, until: s.t + SAY_MS } },
      });
    }
  }
}

/** The end-of-level summary. */
export function results(s: Council) {
  const glowing = CAST_RULES.filter((c) => s.members[c.id].status === "glowing");
  const firstTry = glowing.filter((c) => s.members[c.id].firstTry);
  const silent = CAST_RULES.filter((c) => s.members[c.id].status !== "glowing");
  const top = REPLIES.reduce((a, b) => (s.replies[b.id] > s.replies[a.id] ? b : a));
  return {
    glowing,
    firstTry,
    silent,
    topReply: s.replies[top.id] > 0 ? top : null,
    badge: glowing.length === CAST_RULES.length && s.dims === 0,
  };
}

/**
 * Psychological safety shown in one council, 0–100: how many voices were heard, how many on
 * the first try, and how often you made room, minus every time someone was shut down.
 */
export function safetyScore(s: Council) {
  const r = results(s);
  const raw =
    (r.glowing.length / CAST_RULES.length) * 50 +
    r.firstTry.length * 6 +
    Math.min(s.waits, 2) * 5 +
    (s.endReason === "all" ? 10 : 0) -
    s.dims * 8 -
    s.overruled * 4;
  return Math.round(Math.max(0, Math.min(100, raw)));
}

/** What the council hands on to the rest of the run. */
export function level1Outcome(s: Council): LevelOutcome {
  const r = results(s);
  const trust: Partial<Record<CastId, number>> = {};
  for (const c of CAST_RULES) {
    const m = s.members[c.id];
    trust[c.id] =
      m.status === "glowing" ? (m.firstTry ? 1 : 0.8) : m.status === "silenced" ? 0.2 : 0.35;
  }
  return {
    level: 1,
    won: s.endReason === "all",
    points: s.points,
    kind: "trust",
    shadow: {
      collaborate: s.replies.more + s.replies.why + s.waits,
      command: s.replies.risky + s.replies.gotit,
      avoid: s.replies.notnow + s.overruled,
    },
    badge: r.badge ? "Safe Soil" : undefined,
    summary: `${r.glowing.length} of 5 shared, ${r.firstTry.length} on the first try`,
    skills: { safety: safetyScore(s) },
    carry: { trust, clues: r.glowing.map((c) => c.id), energy: -T.l1DimEnergy * s.dims },
  };
}

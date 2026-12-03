
import type {
  Capability,
  Card,
  Chapter,
  CharacterDef,
  Climax,
  CrewMove,
  CharId,
  Crisis,
  GameEvent,
  GameState,
  LeaderOption,
  MetricKey,
  Metrics,
  Outcome,
  OutcomeCopy,
  WorldId,
} from "@/engine/summit/types";

/** A metric's icon, by name: the screens map it to an icon (components/summit/icons.ts). */
export type MetricIcon = "shield" | "package" | "lifebuoy" | "heart" | "users" | "zap" | "target" | "battery" | "wrench" | "brain";

/**
 * A World is a content pack for the shared simulation core (Gamified Simulation Framework §17):
 * the engine rules stay identical; story, cast, vocabulary and visuals change.
 */
export type World = {
  id: WorldId;
  kind: string;
  title: string;
  subtitle: string;
  /** The single sentence a player must be able to repeat back. */
  goal: string;
  pitch: string;
  /** The "Read more" on the mission card: why play this one and what it builds. */
  learning: {
    why: string;
    /** One line per day, in order. */
    youWillPractise: string[];
    atWork: string;
  };
  /** The animated mission briefing: who you are and the situation in three beats. */
  briefing: { you: string; beats: [string, string, string] };
  duration: string;
  visual: "mountain" | "tower" | "space";
  /** Labels for the 6 progress milestones (start + 5 chapters), bottom → top. */
  stageLabels: string[];
  milestoneWord: string;
  teamLabel: string;
  /** Who "system" messages come from (Base Station, Mission Control…). */
  systemSender: string;
  /** Where conversations take place, shown in the conversation header. */
  conversationSetting: string;
  /** The seat the player occupies, and the characters they may play in it. */
  leaderOptions?: LeaderOption[];
  leaderTitle: string;
  crisisRoomName: string;
  conversationName: string;
  progressName: string;
  formatProgress: (altitude: number) => { value: string; unit: string };
  pressureName: string;
  drainName: string;
  /** Short context handed to the AI so characters stay in-world. */
  aiContext: string;
  metrics: Record<
    MetricKey,
    { label: string; short: string; hint: string; color: string; icon: MetricIcon }
  >;
  startMetrics: Metrics;
  characters: CharacterDef[];
  chapters: Chapter[];
  cards: Card[];
  events: GameEvent[];
  crises: Crisis[];
  crisisExtras: (optionId: string, s: GameState) => Omit<Outcome, "result"> | null;
  objectiveRewards: Record<string, Partial<Metrics>>;
  intro: { from: string; subject: string; body: string }[];
  /** What each crew member does unasked when they trust you, and when they've stopped. */
  crewMoves?: Record<CharId, { initiative: CrewMove; withdraw: CrewMove }>;
  /** Who is carrying or running what right now, so the player never has to remember it. */
  duties?: Duties;
  /** The timed final sequence, played after the last decision room. */
  climax?: Climax;
  outcomes: Record<"summit" | "partial" | "retreat", OutcomeCopy>;
  transfer: string[];
};

export type Duty = { job: string; /** Set when they're away from the team. */ away?: string };

export type Duties = {
  title: string;
  /** One line on the thing everyone shares (the oxygen count, where the power goes). */
  summary: (s: GameState) => string | null;
  people: (s: GameState) => Partial<Record<CharId, Duty>>;
};

export const CAMP_ALTITUDE = [2800, 4200, 5400, 6500, 7400, 8150];

/** A simple model to practise each capability with, and what each level of it looks like. */
export const CAPABILITY_GUIDE: Record<
  Capability,
  { model: string; steps: [string, string, string]; levels: [string, string, string, string] }
> = {
  empathy: {
    model: "Notice · Name · Ask",
    steps: [
      "Notice what is different about the person today.",
      "Name it without judging: “You've gone quiet.”",
      "Ask, then wait longer than is comfortable.",
    ],
    levels: [
      "Misses or overrides how people feel.",
      "Notices feelings once they are stated outright.",
      "Picks up unstated signals and checks them.",
      "Reads the room early and adjusts before it costs anything.",
    ],
  },
  coaching: {
    model: "GROW",
    steps: [
      "Goal: what do they want to get to?",
      "Reality and options: what is true now, and what could they try?",
      "Will: what will they do, and by when?",
    ],
    levels: [
      "Gives the answer.",
      "Asks questions, then gives the answer.",
      "Helps people reach their own answer.",
      "Leaves people more capable each time, even under pressure.",
    ],
  },
  strategy: {
    model: "The trade-off test",
    steps: [
      "Name what you gain and what you give up.",
      "Ask what this choice costs you three days from now.",
      "Decide, and say the trade-off out loud.",
    ],
    levels: [
      "Reacts to whatever is loudest.",
      "Weighs the options in front of them.",
      "Chooses with later consequences in view.",
      "Shapes the week so the hard choices get easier.",
    ],
  },
  delegation: {
    model: "Right person · Clear outcome · Step back",
    steps: [
      "Match the job to the person's strength and current load.",
      "Agree the outcome and when you'll check in, not the method.",
      "Step back. Check at the agreed time, not before.",
    ],
    levels: [
      "Does it personally.",
      "Hands out tasks but keeps the decisions.",
      "Hands the outcome to the right person.",
      "Builds a team that takes ownership without being asked.",
    ],
  },
  communication: {
    model: "What · Why · What next",
    steps: [
      "Say what you know and what you don't.",
      "Say why it matters to the listener.",
      "Say what happens next, and ask what you've missed.",
    ],
    levels: [
      "Information arrives late or one-way.",
      "Shares decisions once they are made.",
      "Shares early and invites challenge.",
      "Makes it normal for bad news to travel fast.",
    ],
  },
  risk: {
    model: "The pre-mortem",
    steps: [
      "Imagine it failed. What was the cause?",
      "Ask the person closest to the work what worries them.",
      "Set the trigger now for when you'll stop or change course.",
    ],
    levels: [
      "Finds out about risk when it lands.",
      "Asks about risk when prompted.",
      "Looks for the weak point before committing.",
      "Sets tripwires in advance and honours them.",
    ],
  },
  integrity: {
    model: "Own · Explain · Repair",
    steps: [
      "Own it in the first sentence, without a “but”.",
      "Explain what happened, not who is to blame.",
      "Say what you'll do to repair it, then do it.",
    ],
    levels: [
      "Hides or softens bad news.",
      "Tells the truth when asked.",
      "Volunteers the truth, including own mistakes.",
      "Is the reason the team feels safe telling the truth.",
    ],
  },
  resilience: {
    model: "Pause · Check · Choose",
    steps: [
      "Pause before the next decision when you feel rushed.",
      "Check your own state: tired, angry or afraid?",
      "Choose what only you must do, and hand over the rest.",
    ],
    levels: [
      "Runs on empty and decides that way.",
      "Notices fatigue after it has cost something.",
      "Protects own energy so judgement holds.",
      "Stays steady under pressure and steadies others.",
    ],
  },
  safety: {
    model: "Invite · Thank · Explore",
    steps: [
      "Invite the quiet voices by name: “What do you see?”",
      "Thank people for bad news and odd ideas, every time.",
      "Explore what they said with a question before you judge it.",
    ],
    levels: [
      "Talks over people, so they stop speaking up.",
      "Asks for views but reacts badly when they come.",
      "Makes it normal to speak up, disagree or admit a mistake.",
      "Builds a team where hard truths come out early.",
    ],
  },
  conflict: {
    model: "Positions → Interests → Options",
    steps: [
      "Hear each side's position without taking a side.",
      "Ask what each person really needs, and why.",
      "Build options together that meet both needs.",
    ],
    levels: [
      "Avoids the conflict or picks a winner fast.",
      "Lets each side speak but splits the difference.",
      "Finds the needs under the positions and works from there.",
      "Turns disagreement into better ideas and stronger trust.",
    ],
  },
  problemSolving: {
    model: "Define · Hypothesise · Test small",
    steps: [
      "Define the real problem in one sentence before acting.",
      "Hypothesise: name the most likely cause and how you would know.",
      "Test small and cheap first, then change course if wrong.",
    ],
    levels: [
      "Jumps to the first fix and hopes.",
      "Tries several fixes but without a clear question.",
      "Names the problem, tests one idea, learns from the result.",
      "Helps the team think clearly when the problem is new.",
    ],
  },
};

export const CAPABILITIES: Record<Capability, { label: string; family: string; blurb: string }> = {
  empathy: {
    label: "Emotional Intelligence",
    family: "Interpersonal",
    blurb: "Reads and responds to what people feel, not only what they say.",
  },
  coaching: {
    label: "Coaching",
    family: "Leadership",
    blurb: "Helps people find their own answers and grow capability.",
  },
  strategy: {
    label: "Strategic Thinking",
    family: "Problem Solving",
    blurb: "Makes trade-offs with the long game in view.",
  },
  delegation: {
    label: "Delegation",
    family: "Execution",
    blurb: "Uses the team's strengths instead of doing it all personally.",
  },
  communication: {
    label: "Communication",
    family: "Communication",
    blurb: "Clear, timely, two-way information flow.",
  },
  risk: {
    label: "Risk Judgement",
    family: "Business",
    blurb: "Surfaces and weighs risk before it surfaces itself.",
  },
  integrity: {
    label: "Accountability & Integrity",
    family: "Leadership",
    blurb: "Tells the truth under pressure and owns outcomes.",
  },
  resilience: {
    label: "Resilience",
    family: "Self-Mastery",
    blurb: "Manages own energy so judgement survives the pressure.",
  },
  safety: {
    label: "Psychological Safety",
    family: "Interpersonal",
    blurb: "Makes it safe for people to speak up, disagree and admit mistakes.",
  },
  conflict: {
    label: "Conflict Resolution",
    family: "Interpersonal",
    blurb: "Turns clashes into solutions by finding what each side really needs.",
  },
  problemSolving: {
    label: "Problem Solving",
    family: "Problem Solving",
    blurb: "Defines the real problem, then tests small ideas before betting big.",
  },
};

/**
 * The eight skills the three mission worlds train and observe. The pre-mission
 * self-rating and the week's briefing use only these; the rest come from Mycelia.
 */
export const CORE_CAPABILITIES: Capability[] = [
  "empathy",
  "coaching",
  "strategy",
  "delegation",
  "communication",
  "risk",
  "integrity",
  "resilience",
];

export const charIds = (s: GameState) => Object.keys(s.chars);

export function avgStress(s: GameState) {
  const ids = charIds(s);
  return ids.reduce((a, id) => a + s.chars[id].stress, 0) / Math.max(1, ids.length);
}

export function avgRelationship(s: GameState) {
  const ids = charIds(s);
  return ids.reduce((a, id) => a + s.chars[id].relationship, 0) / Math.max(1, ids.length);
}

export const clampProgress = (n: number, total: number): [number, number] => [
  Math.min(n, total),
  total,
];

/** Attach who proposes each crisis option, so choosing reads as backing a person. */
export function withBackers(crises: Crisis[], by: Record<string, CharId>): Crisis[] {
  return crises.map((c) => ({
    ...c,
    options: c.options.map((o) => ({ ...o, by: by[o.id] ?? o.by })),
  }));
}

/** Generic evidence for crisis options a world didn't annotate. */
export function genericCrisisEvidence(w: World, optionId: string): Omit<Outcome, "result"> {
  const crisis = w.crises.find((c) => c.options.some((o) => o.id === optionId));
  const opt = crisis?.options.find((o) => o.id === optionId);
  if (!opt) return {};
  const e = opt.effects;
  const risky = (e.trust ?? 0) < 0 || (e.self ?? 0) < 0;
  const net = (e.trust ?? 0) + (e.self ?? 0);
  return {
    evidence: [
      {
        cap: risky ? "risk" : "strategy",
        weight: risky ? -1 : net > 6 ? 1.5 : 1,
        note: risky
          ? `Chose “${opt.label.replace(/^Option [A-C]: /, "")}” despite the human cost.`
          : `Balanced trade-offs in “${crisis?.title}”.`,
      },
    ],
  };
}

export type { World as WorldPack };

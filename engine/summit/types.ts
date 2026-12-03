/**
 * The Summit Window's game types (from the original Aarohan app's src/lib/game/types.ts). The
 * engine is world-agnostic: a World is a content pack (see world.ts). Only the Expedition world
 * ("The Summit Window") is migrated so far; WorldId keeps the others for when they follow.
 */
import type { Capability } from "@/lib/game/types";

/** The four team metrics every world relabels (Expedition: trust, supplies, safety, energy). */
export type MetricKey = "trust" | "momentum" | "delivery" | "self";

export type { Capability };

export type Metrics = Record<MetricKey, number>;

export type CharId = string;

export type WorldId = "workplace" | "expedition" | "space";


export type CharDelta = { relationship?: number; stress?: number; confidence?: number };

export type CharState = {
  relationship: number;
  stress: number;
  confidence: number;
  mood: string;
  lastNote: string;
  meetings: number;
};

export type Evidence = { cap: Capability; weight: number; note: string };

export type Tone = "good" | "warn" | "bad" | "neutral";

/** A consequence scheduled for a later round (Consequence Engine). */
export type DelayedSpec = {
  id: string;
  inRounds: number;
  title: string;
  text: string;
  tone: Tone;
  effects?: Partial<Metrics>;
  chars?: Partial<Record<CharId, CharDelta>>;
  target?: "most_stressed" | "lowest_relationship" | "all";
  targetDelta?: CharDelta;
  evidence?: Evidence[];
  setFlags?: string[];
  /** Only fires if this still holds when due. */
  unless?: string;
};

export type PendingConsequence = DelayedSpec & {
  dueRound: number;
  sourceId: string;
  sourceTitle: string;
};

/** Everything a decision (card, crisis option, event choice) can do to the world. */
export type Outcome = {
  effects?: Partial<Metrics>;
  chars?: Partial<Record<CharId, CharDelta>>;
  /** Special targeting resolved by the engine at play time. */
  target?: "most_stressed" | "lowest_relationship" | "all";
  targetDelta?: CharDelta;
  evidence?: Evidence[];
  setFlags?: string[];
  later?: DelayedSpec[];
  ascent?: number;
  result: string;
};

export type CardKind = "people" | "strategy" | "execution" | "stakeholder" | "self" | "risk";

export type Card = Outcome & {
  id: string;
  chapters: number[];
  kind: CardKind;
  title: string;
  flavor: string;
  cost: number;
  minutes: number;
  /** Portrait shown on the card art for people cards. */
  char?: CharId;
  requires?: (s: GameState) => boolean;
  requiresFlag?: string;
  blockedByFlag?: string;
};

export type EventChoice = Outcome & { id: string; label: string; detail: string; minutes?: number };

export type GameEvent = {
  id: string;
  chapters: number[];
  severity: "minor" | "critical";
  title: string;
  text: string;
  from?: CharId | "vp" | "coach" | "system";
  weight: number;
  when?: (s: GameState) => boolean;
  requiresFlag?: string;
  blockedByFlag?: string;
  /** Minor events apply this immediately. */
  outcome?: Outcome;
  tone?: Tone;
  /** Critical events block play until one is chosen. */
  choices?: EventChoice[];
};

export type Objective = {
  id: string;
  label: string;
  progress: (s: GameState) => [number, number];
  reward: string;
};

export type Chapter = {
  index: number;
  camp: string;
  codename: string;
  title: string;
  day: string;
  startClock: number;
  deadlineClock: number;
  rounds: number;
  tokens: number;
  weather: number;
  brief: string[];
  stakes: string;
  crises: string[];
  objectives: Objective[];
  practice: string;
  /** The two leadership capabilities this day is built to exercise. Across the week, all eight. */
  focus: [Capability, Capability];
  /** The day's jobs the leader must hand out before the day starts. */
  plan?: DayPlan;
};

/** One job for the day. Who gets it — and what state they're in — decides how it goes. */
export type PlanTask = {
  id: string;
  label: string;
  detail: string;
  /** The clue: what kind of person this job needs. */
  needs: string;
  best: CharId;
  poor: CharId;
  /** Story lines; `{who}` is replaced with the person's first name. */
  win: string;
  slip: string;
  /** Applied in full when it goes well, halved when it just gets done, reversed when it slips. */
  effects: Partial<Metrics>;
};

export type DayPlan = {
  intro: string;
  /** Crew who can't take a job today, and why. */
  out?: { id: CharId; why: string }[];
  tasks: PlanTask[];
};

export type PlanOwner = CharId | "you";

/** Something a crew member did (or stopped doing) between days, because of how they've been led. */
export type OvernightNote = {
  id: string;
  kind: "initiative" | "withdraw" | "refuse" | "friction" | "carry";
  who?: CharId;
  title: string;
  text: string;
  tone: Tone;
  effects?: Partial<Metrics>;
};

export type CrewMove = { text: string; effects: Partial<Metrics> };

/** One timed call in the final sequence. The week decides which way each option goes. */
export type ClimaxOption = {
  id: string;
  label: string;
  yes: { text: string; effects: Partial<Metrics> };
  no: { text: string; effects: Partial<Metrics> };
};

export type ClimaxBeat = {
  id: string;
  title: string;
  text: string;
  seconds: number;
  /** Whether the week you led has made this moment easier. */
  strong: (s: GameState) => boolean;
  because: { yes: string; no: string };
  options: [ClimaxOption, ClimaxOption];
};

export type Climax = { title: string; intro: string; beats: ClimaxBeat[] };

export type ClimaxCall = {
  beatId: string;
  title: string;
  optionId: string;
  label: string;
  froze: boolean;
  strong: boolean;
  text: string;
  because: string;
  effects: Partial<Metrics>;
};

/** Same-room multiplayer: each player holds a crew seat; leadership rotates daily. */
export type CrewSetup = { players: { name: string; seat: CharId }[] };

export type PeerRating = { from: string; listen: number; clear: number; word?: string };

export type PeerDay = { leader: string; ratings: PeerRating[] };

export type PlanResult = {
  taskId: string;
  label: string;
  who: PlanOwner | null;
  fit: "best" | "ok" | "poor" | "self" | "none";
  result: "win" | "ok" | "slip";
  /** Why the person's state changed the result, if it did. */
  why?: string;
  /** The player had flagged this job and was there when it started to slide. */
  caught?: boolean;
  line: string;
  effects: Partial<Metrics>;
};

export type DayPlanState = {
  assign: Record<string, PlanOwner>;
  /** The job the player said they were most worried about (their prediction). */
  worry: string | null;
  rested: CharId[];
  results: PlanResult[];
};

export type LogKind = "decision" | "event" | "consequence" | "meeting" | "crisis" | "milestone";

export type LogEntry = {
  id: string;
  round: number;
  chapter: number;
  clock: number;
  kind: LogKind;
  title: string;
  detail: string;
  tone: Tone;
  effects?: Partial<Metrics>;
  sourceId?: string;
  causedBy?: string;
};

export type InboxMessage = {
  id: string;
  from: CharId | "vp" | "coach" | "system";
  subject: string;
  body: string;
  round: number;
  clock: number;
  tone: Tone;
  read: boolean;
};

export type EvidenceEntry = Evidence & { round: number; chapter: number; source: string };

export type Phase =
  | "title"
  | "briefing"
  | "setup"
  | "baseline"
  | "chapter_intro"
  | "plan"
  | "climax"
  | "journal"
  | "play"
  | "crisis"
  | "camp_reached"
  | "debrief";

export type Toast = {
  id: string;
  title: string;
  text: string;
  tone: Tone;
  effects?: Partial<Metrics>;
  kind: LogKind;
  /** A day-plan job reporting back: shown in the jobs tracker, not as a pop-up. */
  fromPlan?: boolean;
  /** For an echo: the earlier choice it comes from. */
  source?: string;
};

export type CharacterDef = {
  id: CharId;
  name: string;
  role: string;
  initials: string;
  /** Portrait image; worlds without photography use a monogram medallion. */
  avatar?: string;
  color: string;
  relationship: number;
  stress: number;
  confidence: number;
  mood: string;
  recent: string;
  motivation: string;
  communicationStyle: string;
  needs: string;
  stressors: string;
  coachingTip: string;
  /** Unlocked after the first conversation — the information only they hold. */
  hidden: string;
  /** Offline replies when no AI key is configured. */
  lines: { probe: string; warm: string; blame: string; neutral: string };
};

export type CrisisOption = {
  id: string;
  /** The team member who proposes this action — choosing it means backing them. */
  by?: CharId;
  label: string;
  description: string;
  tradeoffs: string;
  effects: Partial<Metrics>;
};

export type Crisis = {
  id: string;
  phase: string;
  timeLabel: string;
  title: string;
  severity: "CRITICAL" | "HIGH" | "MEDIUM";
  summary: string;
  stakeholders: string[];
  options: CrisisOption[];
  outcomes: Record<
    string,
    { summary: string; leadershipLesson: string; stakeholderReaction: string }
  >;
};

export type OutcomeCopy = { title: string; line: string };

/** A playable character for the leader seat: same authority, different starting credibility. */
export type LeaderOption = {
  id: string;
  name: string;
  tagline: string;
  /** How the crew reacts at the start. */
  trait: string;
  /** What playing this character trains. */
  trains: string;
  effects?: Partial<Metrics>;
  chars?: Partial<Record<CharId, CharDelta>>;
};

/** One day's reflection, written by the player after the day ends. */
export type JournalEntry = {
  chapter: number;
  skipped: boolean;
  mood?: string;
  ratings: Partial<Record<Capability, number>>;
  change?: string;
  /** Open-ended reflection questions and what the player wrote. */
  answers?: { q: string; a: string }[];
  commitment?: string;
  coachReply: string;
};

/** What one decision did — shown to the player as a round report. */
export type RoundReport = {
  id: string;
  kind: "decision" | "event";
  title: string;
  result: string;
  before: Metrics;
  after: Metrics;
  people: { id: CharId; relationship: number; stress: number }[];
  echoesPlanted: number;
  evidence: Evidence[];
  meanwhile: Toast[];
};

export type GameState = {
  version: 2;
  /** Last id handed out for log/inbox/toast/report entries (engine nextId). */
  ids?: number;
  /** The screen before this one, while stepping back is still safe (nothing locked in yet). */
  back?: GameState;
  /** The round report waiting to be read, if any. */
  report?: RoundReport | null;
  /** How the player rated themselves before day one (1–5 per capability). */
  baseline?: Partial<Record<Capability, number>>;
  /** What the crew did on their own before each day. */
  overnight?: Record<number, OvernightNote[]>;
  /** Crew who won't take a job on a given day. */
  sidelined?: Record<number, { id: CharId; why: string }[]>;
  /** The timed calls of the final sequence, once it starts. */
  climaxCalls?: ClimaxCall[];
  /** Same-room multiplayer seats, if playing as a crew. */
  crew?: CrewSetup;
  crewMode?: boolean;
  /** What the crew said about each day's leader. */
  peer?: Record<number, PeerDay>;
  /** Each day's crew plan, the player's prediction and how it played out. */
  plans?: Record<number, DayPlanState>;
  /** Daily reflections, one per completed day. */
  journal?: JournalEntry[];
  /** How many hint levels the player opened (shown as "guidance used", never a penalty). */
  hintsUsed?: number;
  world: WorldId;
  /** The character the player chose to play (worlds with leader options). */
  leader?: string;
  /** The capability the player chose to practise this session. */
  devGoal?: Capability;
  seed: number;
  rng: number;
  phase: Phase;
  chapter: number;
  roundInChapter: number;
  totalRounds: number;
  tokens: number;
  clock: number;
  metrics: Metrics;
  chars: Record<CharId, CharState>;
  camp: number;
  altitude: number;
  hand: string[];
  played: string[];
  flags: string[];
  firedEvents: string[];
  pending: PendingConsequence[];
  evidence: EvidenceEntry[];
  log: LogEntry[];
  inbox: InboxMessage[];
  activeEvent: string | null;
  crisisChoices: Record<string, string>;
  meetingsThisChapter: CharId[];
  objectivesMet: string[];
  medallions?: string[];
  equippedMedallion?: string | null;
  toasts: Toast[];
  deltas: Partial<Metrics>;
  startedAt: number;
  activeMs: number;
  outcome: "summit" | "partial" | "retreat" | null;
  redraws: number;
};

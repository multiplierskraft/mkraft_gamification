/**
 * One playthrough of Mycelia: five levels in a row. What you did in one level carries into the
 * next — who trusts you, the clues you hold, the paths you opened — and the end of the run is
 * judged on all of it. Pure rules: no React, no browser storage (see components/mycelia/run.ts).
 */
import { emptyForest, forestOf, nextForest, type Forest, type ThreadId } from "./forest";
import { perkGrowth } from "./perks";
import { T } from "./tuning";
import { newSeed } from "./variation";
import type { CastId } from "./level1";

export type Shadow = { command: number; avoid: number; collaborate: number };
export type ScoreKind = "trust" | "clarity" | "resolution" | "insight" | "growth";

/** What a finished level hands back to the run. */
export type LevelOutcome = {
  level: 1 | 2 | 3 | 4 | 5;
  won: boolean;
  points: number;
  kind: ScoreKind;
  shadow: Shadow;
  badge?: string;
  reflection?: string;
  /** One line for the run summary. */
  summary: string;
  /** Skills shown in this level, 0–100, keyed by skill id. */
  skills: Partial<
    Record<"safety" | "communication" | "conflict" | "problemSolving" | "strategy", number>
  >;
  /** Changes to what carries forward. */
  carry: {
    trust?: Partial<Record<CastId, number>>;
    clues?: CastId[];
    shortcut?: boolean;
    accord?: "full" | "partial" | "none";
    causeFound?: boolean;
    energy?: number;
    /** Gloom creatures still circling at the end: they follow you into the next level. */
    gloom?: number;
    /** Rot the level added to the forest (negative: it cleared some). */
    blight?: number;
    /** Unfinished business from earlier levels that was resolved during this one. */
    resolved?: ThreadId[];
    /** Level 5: how each of the four calls went (did the water reach the Heartwood…). */
    finale?: Partial<Record<"water" | "flare" | "message" | "quiet", "good" | "ok" | "bad">>;
  };
  /** What the level did to the Heartwood: health given back, and lost to disasters. */
  heart?: { gain: number; lost: number; disasters: number };
};

export type Ending = "bloom" | "flicker" | "dark";

export type Run = {
  version: 1;
  id: string;
  startedAt: number;
  relaxed: boolean;
  /** The next level to play; 6 once the run is over. */
  level: number;
  results: LevelOutcome[];
  /** How much each mushroom trusts you, 0–1. Shapes what they share and how they help. */
  trust: Record<CastId, number>;
  /** Mushrooms whose Level 1 clue you hold. */
  clues: CastId[];
  shortcut: boolean;
  accord: "full" | "partial" | "none" | null;
  causeFound: boolean;
  /** The Elder's own reserve, 0–100. Run it down and the ending flickers. */
  energy: number;
  /** The Heartwood's health, 0–100: the score of the run. It starts grey at 20. */
  health?: number;
  /** +5 from a Spore Sprint break, once. */
  growthBonus: number;
  /** Hidden finds picked up at the forest's edge (ids from perks.ts). */
  perks?: string[];
  ending?: Ending;
  /** Which content version (words and numbers) the run is played with; set by the server. */
  contentVersion?: number | null;
  /**
   * Deals out this run's variations: where the quiet ones hide, the relay order, where the
   * clues lie, the order answers are shown in. None (older runs): the original layout.
   */
  seed?: number | null;
  /** What the levels left behind: Gloom that follows you, rot in the forest, unfinished business. */
  forest?: Forest;
};

const IDS: CastId[] = ["morel", "inkcap", "bracket", "puffball", "chanterelle"];

export function newRun(relaxed = false): Run {
  return {
    version: 1,
    id: `run_${Date.now()}`,
    startedAt: Date.now(),
    relaxed,
    level: 1,
    results: [],
    trust: Object.fromEntries(IDS.map((id) => [id, T.startTrust])) as Record<CastId, number>,
    clues: [],
    shortcut: false,
    accord: null,
    causeFound: false,
    energy: T.startEnergy,
    health: T.startHealth,
    growthBonus: 0,
    seed: newSeed(),
    forest: emptyForest(),
  };
}

const clamp01 = (n: number) => Math.max(0, Math.min(1, n));

/** Folds a finished level into the run and moves on to the next one. */
export function applyOutcome(r: Run, o: LevelOutcome): Run {
  const trust = { ...r.trust };
  // Replaying a level replaces what it did to the tree.
  const prev = r.results.find((x) => x.level === o.level);
  for (const [id, v] of Object.entries(o.carry.trust ?? {})) trust[id as CastId] = clamp01(v!);
  const results = [...r.results.filter((x) => x.level !== o.level), o].sort(
    (a, b) => a.level - b.level,
  );
  const next: Run = {
    ...r,
    results,
    trust,
    clues: o.carry.clues ?? r.clues,
    shortcut: o.carry.shortcut ?? r.shortcut,
    accord: o.carry.accord ?? r.accord,
    causeFound: o.carry.causeFound ?? r.causeFound,
    energy: Math.max(0, Math.min(100, r.energy + (o.carry.energy ?? 0))),
    health: Math.max(
      0,
      Math.min(
        100,
        healthOf(r) -
          (prev?.heart ? prev.heart.gain - prev.heart.lost : 0) +
          (o.heart ? o.heart.gain - o.heart.lost : 0),
      ),
    ),
    level: Math.max(r.level, o.level + 1),
    forest: nextForest(forestOf(r), o),
  };
  return o.level === 5 ? { ...next, ending: endingOf(next) } : next;
}

export const healthOf = (r: Run) => r.health ?? T.startHealth;

export const averageTrust = (r: Run) => IDS.reduce((a, id) => a + r.trust[id], 0) / IDS.length;

/** Trust multiplies the whole score: a grove that trusts you achieves more together. */
export function multiplier(r: Run) {
  const t = averageTrust(r);
  return t >= 0.8 ? 3 : t >= 0.55 ? 2 : 1;
}

export const KIND_LABEL: Record<ScoreKind, string> = {
  trust: "Trust",
  clarity: "Clarity",
  resolution: "Resolution",
  insight: "Insight",
  growth: "Growth",
};

export function groveScore(r: Run) {
  const parts: Record<ScoreKind, number> = {
    trust: 0,
    clarity: 0,
    resolution: 0,
    insight: 0,
    growth: r.growthBonus + perkGrowth(r.perks),
  };
  for (const o of r.results) parts[o.kind] += Math.max(0, o.points);
  const base = Object.values(parts).reduce((a, b) => a + b, 0);
  const m = multiplier(r);
  return { parts, base, multiplier: m, total: base * m };
}

export function shadowOf(r: Run): Shadow {
  return r.results.reduce(
    (a, o) => ({
      command: a.command + o.shadow.command,
      avoid: a.avoid + o.shadow.avoid,
      collaborate: a.collaborate + o.shadow.collaborate,
    }),
    { command: 0, avoid: 0, collaborate: 0 },
  );
}

/**
 * The ending is the Heartwood's health. Blooms at 80 or more, Recovers at 50 to 79, Withers
 * below 50 (by default: T.bloomAt, T.recoverAt). A lost finale can't bloom, however healthy
 * the tree was before it.
 */
export function endingOf(r: Run): Ending {
  const h = healthOf(r);
  const won = r.results.find((o) => o.level === 5)?.won;
  if (h >= T.bloomAt && won) return "bloom";
  return h >= T.recoverAt ? "flicker" : "dark";
}

export const ENDINGS: Record<Ending, { title: string; line: string }> = {
  bloom: {
    title: "Heartwood Blooms",
    line: "The tree is bright, healthy and flowering again, and the whole forest with it. Everyone did this together.",
  },
  flicker: {
    title: "The Heartwood Recovers",
    line: "The tree is alive again, but still pale in places. The Gloom took some of what the grove gave it.",
  },
  dark: {
    title: "The Heartwood Withers",
    line: "Too little reached the tree, and the Gloom took the rest. Look at what was missing: a voice, a message, a need, a clue.",
  },
};

export const LEVELS = [
  { n: 1, name: "Safe Soil", skill: "Psychological safety", kind: "trust" as ScoreKind },
  { n: 2, name: "Signal Roots", skill: "Communication", kind: "clarity" as ScoreKind },
  { n: 3, name: "Knot & Rot", skill: "Conflict", kind: "resolution" as ScoreKind },
  { n: 4, name: "Spore Logic", skill: "Problem solving", kind: "insight" as ScoreKind },
  { n: 5, name: "Heartwood Accord", skill: "Everything together", kind: "growth" as ScoreKind },
] as const;

export const BADGES = [
  { id: "Safe Soil", level: 1, how: "Nobody shut down in the council" },
  { id: "Clear Signal", level: 2, how: "The warning arrived with no distortion" },
  { id: "Knot Untangler", level: 3, how: "An accord that met both sides' needs, with no attacks" },
  { id: "Spore Detective", level: 4, how: "The true cause found in two tests or fewer" },
  { id: "Heartwood Guardian", level: 5, how: "The Heartwood Blooms ending" },
] as const;

export const badgesOf = (r: Run) =>
  BADGES.filter((b) =>
    b.id === "Heartwood Guardian" ? r.ending === "bloom" : r.results.some((o) => o.badge === b.id),
  ).map((b) => b.id);

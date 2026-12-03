/**
 * The player's leadership profile: one record per finished run, kept in this browser.
 * Prototype storage — no account or server. The shape is versioned so a cloud sync can
 * read the same records later.
 */
import { clearMedallionStorage, storageWorld } from "@/components/summit/storage";
import {
  expeditionHealth,
  fingerprint,
  recognitions,
  type FingerprintRow,
} from "@/engine/summit/engine";
import {
  evaluateMedallions,
} from "@/engine/summit/medallions";
import type { Capability, GameState, Metrics, WorldId } from "@/engine/summit/types";
import { CAPABILITIES, CORE_CAPABILITIES } from "@/engine/summit/world";
import { getWorld } from "@/engine/summit/worlds";

const PROFILE_KEY = "aarohan.profile.v1";
/** The older, thinner run log. Read once so earlier runs aren't lost. */
const LEGACY_RUNS_KEY = "aarohan.runs.v1";
const MAX_RUNS = 100;

export type SkillResult = { score: number; level: FingerprintRow["level"]; count: number };

export type ProfileRun = {
  version: 1;
  id: string;
  world: WorldId;
  leader?: string;
  crew: boolean;
  startedAt: number;
  endedAt: number;
  activeMs: number;
  outcome: "summit" | "partial" | "retreat" | null;
  /** The week ended before Day 5 because health or a vital fell too low. */
  earlyEnd: boolean;
  daysPlayed: number;
  health: number;
  metrics: Metrics;
  skills: Partial<Record<Capability, SkillResult>>;
  baseline?: Partial<Record<Capability, number>>;
  /** `skill` is the one the reflection prompt named: "I will use <skill> when…". */
  commitments: { day: number; skill?: string; text: string }[];
  hintsUsed: number;
  recognitions: string[];
  medallions?: string[];
  objectivesMet: number;
};

const CAPS = Object.keys(CAPABILITIES) as Capability[];
const LEVELS: FingerprintRow["level"][] = ["Emerging", "Developing", "Solid", "Strong"];

/** A 0–100 score as a level, with the same cut-offs the mission fingerprint uses. */
export function levelOf(score: number): SkillResult["level"] {
  return score >= 80 ? "Strong" : score >= 62 ? "Solid" : score >= 45 ? "Developing" : "Emerging";
}

function read<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

/** Every finished run, newest first. */
export function loadProfile(): ProfileRun[] {
  const runs = read<ProfileRun[]>(PROFILE_KEY, []);
  const legacy = read<
    {
      id: string;
      world?: WorldId;
      endedAt: number;
      outcome: ProfileRun["outcome"];
      activeMs: number;
      metrics: Metrics;
    }[]
  >(LEGACY_RUNS_KEY, []);
  const known = new Set(runs.map((r) => r.id));
  // Old records carry no skill detail; they still count as missions in the history.
  const migrated: ProfileRun[] = legacy
    .filter((r) => !known.has(r.id))
    .map((r) => ({
      version: 1,
      id: r.id,
      world: r.world ?? "workplace",
      crew: false,
      startedAt: r.endedAt - r.activeMs,
      endedAt: r.endedAt,
      activeMs: r.activeMs,
      outcome: r.outcome,
      earlyEnd: false,
      daysPlayed: 5,
      health: Math.round(
        (r.metrics.trust + r.metrics.momentum + r.metrics.delivery + r.metrics.self) / 4,
      ),
      metrics: r.metrics,
      skills: {},
      commitments: [],
      hintsUsed: 0,
      recognitions: [],
      objectivesMet: 0,
    }));
  // Each game has its own profile: only this world's missions.
  const world = storageWorld();
  return [...runs, ...migrated].filter((r) => r.world === world).sort((a, b) => b.endedAt - a.endedAt);
}

function save(runs: ProfileRun[]) {
  try {
    localStorage.setItem(PROFILE_KEY, JSON.stringify(runs.slice(0, MAX_RUNS)));
  } catch {
    /* storage unavailable: the profile simply isn't kept */
  }
}

export function profileRunOf(s: GameState): ProfileRun {
  const w = getWorld(s.world);
  const skills: ProfileRun["skills"] = {};
  for (const r of fingerprint(s))
    if (r.level !== "Not observed")
      skills[r.cap] = { score: Math.round(r.score), level: r.level, count: r.evidence.length };
  return {
    version: 1,
    id: `${s.seed}_${s.startedAt}`,
    world: s.world,
    leader: w.leaderOptions?.find((o) => o.id === s.leader)?.name,
    crew: Boolean(s.crew),
    startedAt: s.startedAt,
    endedAt: Date.now(),
    activeMs: s.activeMs,
    outcome: s.outcome,
    earlyEnd: s.chapter < w.chapters.length - 1,
    daysPlayed: s.chapter + 1,
    health: Math.round(expeditionHealth(s)),
    metrics: { ...s.metrics },
    skills,
    baseline: s.baseline && Object.keys(s.baseline).length ? s.baseline : undefined,
    commitments: (s.journal ?? [])
      .filter((j) => j.commitment)
      .map((j) => ({
        day: j.chapter + 1,
        skill: CAPABILITIES[w.chapters[j.chapter]?.focus[0]]?.label,
        text: j.commitment!,
      })),
    hintsUsed: s.hintsUsed ?? 0,
    recognitions: recognitions(s).map((r) => r.title),
    medallions: Array.from(new Set([...(s.medallions ?? []), ...evaluateMedallions(s)])),
    objectivesMet: s.objectivesMet.length,
  };
}

/** Saves the finished run; calling it again for the same run updates it in place. */
export function recordProfileRun(s: GameState) {
  if (!s.outcome) return;
  const run = profileRunOf(s);
  const prior = read<ProfileRun[]>(PROFILE_KEY, []).filter((r) => r.id !== run.id);
  // Keep the first end time so a reopened debrief doesn't reorder the history.
  const existing = read<ProfileRun[]>(PROFILE_KEY, []).find((r) => r.id === run.id);
  save([{ ...run, endedAt: existing?.endedAt ?? run.endedAt }, ...prior]);
}

export function clearProfile() {
  try {
    localStorage.removeItem(PROFILE_KEY);
    localStorage.removeItem(LEGACY_RUNS_KEY);
    localStorage.removeItem(MYCELIA_KEY);
    clearMedallionStorage();
  } catch {
    /* ignore */
  }
}

// ─────────────────────────────────────────────────────────────── Mycelia

const MYCELIA_KEY = "aarohan.mycelia.v1";

/**
 * One played Mycelia level. Kept beside the mission runs, not inside them: Mycelia is a
 * real-time game with its own score. Its `skills` feed the same skill history as missions.
 */
export type MyceliaRun = {
  version: 1;
  id: string;
  /** The playthrough this level belonged to (older Level 1 records have none). */
  runId?: string;
  level: 1 | 2 | 3 | 4 | 5;
  name?: string;
  endedAt: number;
  activeMs?: number;
  outcome: "won" | "time" | "lost";
  relaxed: boolean;
  points: number;
  /** One line on how the level went. */
  summary?: string;
  badges: string[];
  /** The Spore Log entry, if the player wrote one. */
  reflection?: string;
  /** Skills this level observed, on the same 0–100 scale as missions. */
  skills?: Partial<Record<Capability, SkillResult>>;
  /** Level 1 detail. */
  shared?: number;
  firstTry?: number;
  shutDowns?: number;
  madeRoom?: number;
  talkedOver?: number;
  topReply?: string;
  /** Psychological safety shown in the council, 0–100 (Level 1). */
  safety?: number;
  /** On the last level of a finished run: how it ended and the Grove Score. */
  ending?: "bloom" | "flicker" | "dark";
  groveScore?: number;
  /** The Heartwood's health at the end of the run, 0–100: the run's score. */
  health?: number;
};

/** Every played Mycelia level, newest first. */
export function loadMyceliaRuns(): MyceliaRun[] {
  return read<MyceliaRun[]>(MYCELIA_KEY, []).sort((a, b) => b.endedAt - a.endedAt);
}

/** Saves a level; calling it again for the same run (to add the reflection) updates it. */
export function recordMyceliaRun(run: MyceliaRun) {
  const all = read<MyceliaRun[]>(MYCELIA_KEY, []);
  const existing = all.find((r) => r.id === run.id);
  const next = [
    { ...existing, ...run, endedAt: existing?.endedAt ?? run.endedAt },
    ...all.filter((r) => r.id !== run.id),
  ];
  try {
    localStorage.setItem(MYCELIA_KEY, JSON.stringify(next.slice(0, MAX_RUNS)));
  } catch {
    /* storage unavailable: the profile simply isn't kept */
  }
}

export type SkillTrend = {
  cap: Capability;
  label: string;
  /** Scores oldest → newest, one per run where the skill was observed. */
  history: number[];
  latest?: SkillResult;
  /** Change from the previous observed run; undefined with fewer than two. */
  change?: number;
  average?: number;
};

/** Mission runs and Mycelia levels as one skill timeline, oldest first. */
function skillTimeline(runs: ProfileRun[], grove: MyceliaRun[]) {
  return [
    ...runs.map((r) => ({ endedAt: r.endedAt, skills: r.skills })),
    ...grove.map((g) => ({ endedAt: g.endedAt, skills: g.skills ?? {} })),
  ].sort((a, b) => a.endedAt - b.endedAt);
}

/** One trend per skill. Mycelia levels count as observations too, ordered by when they ended. */
export function skillTrends(runs: ProfileRun[], grove: MyceliaRun[] = []): SkillTrend[] {
  const oldestFirst = skillTimeline(runs, grove);
  return CAPS.map((cap) => {
    const seen = oldestFirst.map((r) => r.skills[cap]).filter((x): x is SkillResult => !!x);
    const history = seen.map((x) => x.score);
    return {
      cap,
      label: CAPABILITIES[cap].label,
      history,
      latest: seen.at(-1),
      change: history.length >= 2 ? history.at(-1)! - history.at(-2)! : undefined,
      average: history.length
        ? Math.round(history.reduce((a, b) => a + b, 0) / history.length)
        : undefined,
    };
  });
}

/** The 1–5 self-rating on the same 0–100 scale as observed scores (1 → 10, 5 → 90). */
const selfScore = (r: number) => r * 20 - 10;

export type SelfGap = {
  cap: Capability;
  label: string;
  self: number;
  observed: number;
  gap: number;
};

/** Where the player's self-rating and their decisions disagree most, in one run. */
export function selfGaps(run: ProfileRun): SelfGap[] {
  if (!run.baseline) return [];
  return CAPS.flatMap((cap) => {
    const self = run.baseline?.[cap];
    const obs = run.skills[cap];
    if (!self || !obs) return [];
    return [
      {
        cap,
        label: CAPABILITIES[cap].label,
        self,
        observed: obs.score,
        gap: selfScore(self) - obs.score,
      },
    ];
  }).sort((a, b) => Math.abs(b.gap) - Math.abs(a.gap));
}

export type ProfileSummary = {
  missions: number;
  fullSuccesses: number;
  totalMs: number;
  strongest?: SkillTrend;
  growth?: SkillTrend;
  bestByWorld: Partial<Record<WorldId, ProfileRun>>;
};

const RANK = { summit: 3, partial: 2, retreat: 1 } as const;

export function summarise(runs: ProfileRun[], grove: MyceliaRun[] = []): ProfileSummary {
  const trends = skillTrends(runs, grove).filter((t) => t.average !== undefined);
  const byAvg = [...trends].sort((a, b) => b.average! - a.average!);
  const bestByWorld: ProfileSummary["bestByWorld"] = {};
  for (const r of runs) {
    const cur = bestByWorld[r.world];
    const score = (x: ProfileRun) => (x.outcome ? RANK[x.outcome] : 0) * 1000 + x.health;
    if (!cur || score(r) > score(cur)) bestByWorld[r.world] = r;
  }
  return {
    missions: runs.length,
    fullSuccesses: runs.filter((r) => r.outcome === "summit").length,
    totalMs: runs.reduce((a, r) => a + r.activeMs, 0),
    strongest: byAvg.at(0),
    growth: byAvg.length > 1 ? byAvg.at(-1) : undefined,
    bestByWorld,
  };
}

export type LevelChange = { cap: Capability; label: string; from: string; to: string; up: boolean };

/** Skills whose level moved since the player's previous run with skill data. */
export function changesSincePrevious(runs: ProfileRun[], runId: string): LevelChange[] {
  const i = runs.findIndex((r) => r.id === runId);
  const cur = runs.at(i);
  const prev = runs.slice(i + 1).find((r) => Object.keys(r.skills).length);
  if (i < 0 || !cur || !prev) return [];
  return CAPS.flatMap((cap) => {
    const a = prev.skills[cap];
    const b = cur.skills[cap];
    if (!a || !b || a.level === b.level) return [];
    return [
      {
        cap,
        label: CAPABILITIES[cap].label,
        from: a.level,
        to: b.level,
        up: LEVELS.indexOf(b.level) > LEVELS.indexOf(a.level),
      },
    ];
  });
}

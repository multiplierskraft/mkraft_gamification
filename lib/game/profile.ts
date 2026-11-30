/**
 * The player's Grove history, kept in this browser (key `aarohan.mycelia.v1`, same shape as the
 * original app so existing saves carry over). This is the slice of the original
 * `src/lib/game/profile.ts` the Grove uses; the mission profile stays behind until it migrates.
 * Backend plan: these records become rows written by `POST /api/grove/attempts/:id/complete`.
 */
import type { Capability, SkillLevel } from "@/lib/game/types";

const MAX_RUNS = 100;

export type SkillResult = { score: number; level: SkillLevel; count: number };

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

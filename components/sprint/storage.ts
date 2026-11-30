/** Spore Sprint's local scoreboard. It lives in this browser only. */

const KEY = "aarohan.sprint.v1";
const SESSION_RAN = "aarohan.sprint.ran";
const SESSION_CLAIMED = "aarohan.sprint.growthClaimed";

/** Every finished run gives this many Fun Points on top of the spores. */
export const FINISH_BONUS = 5;

export type BadgeId = "champion" | "collector" | "improved";

export const BADGES: Record<BadgeId, { name: string; text: string }> = {
  champion: { name: "Recharge Champion", text: "A new personal best." },
  collector: { name: "Spore Collector", text: "20 or more spores in one run." },
  improved: { name: "Most Improved", text: "Your biggest jump since your last run." },
};

export type SprintSave = {
  best: number;
  total: number;
  runs: number;
  /** Spores in the last run, to measure improvement. */
  last: number | null;
  /** The biggest jump between two runs so far. */
  bestJump: number;
  badges: BadgeId[];
};

const EMPTY: SprintSave = { best: 0, total: 0, runs: 0, last: null, bestJump: 0, badges: [] };

export function loadSprint(): SprintSave {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return { ...EMPTY };
    const v = JSON.parse(raw) as Partial<SprintSave>;
    return {
      best: Number(v.best) || 0,
      total: Number(v.total) || 0,
      runs: Number(v.runs) || 0,
      last: typeof v.last === "number" ? v.last : null,
      bestJump: Number(v.bestJump) || 0,
      badges: Array.isArray(v.badges) ? v.badges.filter((b) => b in BADGES) : [],
    };
  } catch {
    return { ...EMPTY };
  }
}

function saveSprint(s: SprintSave) {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    // Storage full or blocked: the run still counts on screen.
  }
}

export type RunResult = {
  spores: number;
  points: number;
  newBest: boolean;
  earned: BadgeId[];
  save: SprintSave;
};

/** Save a finished run and work out which badges it earned. */
export function recordRun(spores: number): RunResult {
  const prev = loadSprint();
  const earned: BadgeId[] = [];
  const newBest = spores > prev.best;
  if (newBest && spores > 0) earned.push("champion");
  if (spores >= 20) earned.push("collector");
  const jump = prev.last === null ? 0 : spores - prev.last;
  if (jump >= 5 && jump > prev.bestJump) earned.push("improved");

  const points = spores + FINISH_BONUS;
  const save: SprintSave = {
    best: Math.max(prev.best, spores),
    total: prev.total + points,
    runs: prev.runs + 1,
    last: spores,
    bestJump: Math.max(prev.bestJump, jump),
    badges: [...new Set([...prev.badges, ...earned])],
  };
  saveSprint(save);
  try {
    sessionStorage.setItem(SESSION_RAN, "1");
  } catch {
    // ignore
  }
  return { spores, points, newBest, earned, save };
}

/**
 * +5 Growth for the Mycelia game, once per browser session, and only after a
 * sprint run was finished in this session. Returns 0 otherwise.
 */
export function claimSprintGrowth(): number {
  try {
    if (sessionStorage.getItem(SESSION_RAN) !== "1") return 0;
    if (sessionStorage.getItem(SESSION_CLAIMED) === "1") return 0;
    if (loadSprint().runs < 1) return 0;
    sessionStorage.setItem(SESSION_CLAIMED, "1");
    return 5;
  } catch {
    return 0;
  }
}

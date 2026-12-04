/**
 * The game's numbers: clocks, points, thresholds and effects. Like the words (text.ts), they
 * come from the content version a run is played with, so an admin can change them without a
 * deploy. Each run keeps its version, and the server's replay puts the same numbers in place
 * before it scores a level, so the browser and the server always agree.
 *
 * The rules read `T.someNumber` at the moment they need it. `applyTuning` writes a version's
 * numbers into `T` in place; anything it doesn't give goes back to the defaults below.
 *
 * What stays in code: which answer is good or bad, the shapes of the skill formulas, ids and
 * the world's geometry.
 */

export type TuningSpec = {
  key: string;
  group: string;
  label: string;
  value: number;
  min: number;
  max: number;
  /** Whole numbers only. */
  int?: boolean;
  help?: string;
};

const n = (
  group: string,
  key: string,
  value: number,
  label: string,
  min: number,
  max: number,
  extra: Partial<TuningSpec> = {},
): TuningSpec => ({ key, group, label, value, min, max, int: Number.isInteger(value), ...extra });

/** Every number, with its default, its limits and what it does. */
export const TUNING_SPEC: TuningSpec[] = [
  // ── The whole run ──
  n("Run", "startHealth", 20, "Heartwood health at the start", 0, 100),
  n("Run", "levelHeal", 16, "Most health one level can give back", 0, 40),
  n("Run", "disasterAt", 2, "Poor choices in a row before a disaster", 1, 10),
  n("Run", "disasterCost", 4, "Health lost per disaster (and again if one is still active)", 0, 30),
  n("Run", "blastAt", 3, "Creatures circling you after which one more poor choice blasts you out and restarts the level (0 = never)", 0, 10),
  n("Run", "startTrust", 0.4, "Each mushroom's trust at the start (0–1)", 0, 1, { int: false }),
  n("Run", "startEnergy", 80, "Elder's energy at the start", 0, 100),
  n("Run", "bloomAt", 80, "Health needed for the Bloom ending (Level 5 must be won too)", 0, 100),
  n("Run", "recoverAt", 50, "Health needed for the Recovers ending", 0, 100),
  n("Run", "relaxedPace", 0.5, "Relaxed mode: speed of the rot and the Long Dark (1 = normal)", 0.1, 1, { int: false }),
  n("Run", "levelSeconds", 1200, "Every level's clock, seconds (Level 3's rot and Level 5's dark are timed to it)", 60, 3600),
  n("Run", "mistakeWarnAt", 3, "Poor choices in a level before the game warns you and offers a restart (0 = never)", 0, 10),
  n("Run", "gloomCarryMax", 2, "Most Gloom creatures that follow you into the next level", 0, 10),
  n("Run", "blightPerMistake", 2, "Forest rot added by a poor choice, %", 0, 20),
  n("Run", "blightPerDisaster", 8, "Forest rot added by a disaster, %", 0, 40),
  n("Run", "blightHealGood", 1, "Forest rot cleared by a good choice, %", 0, 20),
  n("Run", "hideFindRadius", 5, "Levels 2–5: how close you must walk to find a hidden mushroom", 2, 15, { int: false }),
  n("Run", "hintBelowSeconds", 180, "Time left when the game starts pointing to mushrooms still hiding, seconds (0 = never)", 0, 3600),
  n("Run", "nudgeFromSeconds", 300, "Time left when the clock starts ticking, seconds (0 = never)", 0, 3600),
  n("Run", "nudgeEverySeconds", 30, "How often the ticking clock nudges you, seconds", 5, 300),

  // ── Level 1 ──
  n("Level 1 · Safe Soil", "councilSeconds", 1200, "Council clock, seconds", 30, 3600),
  n("Level 1 · Safe Soil", "silentSeconds", 12, "Seconds a shut-down mushroom stays silent", 1, 120),
  n("Level 1 · Safe Soil", "l1FirstTryPoints", 10, "Points: a mushroom glows on the first try", -50, 100),
  n("Level 1 · Safe Soil", "l1RetryPoints", 5, "Points: a mushroom glows after a retry", -50, 100),
  n("Level 1 · Safe Soil", "l1WaitPoints", 5, "Points: asking a loud one to wait", -50, 100),
  n("Level 1 · Safe Soil", "l1ShutDownPenalty", 5, "Points lost: a mushroom is shut down", -50, 100),
  n("Level 1 · Safe Soil", "searchBonus", 5, "Points per hidden mushroom found without listening", 0, 50),
  n("Level 1 · Safe Soil", "l1DimEnergy", 3, "Energy lost per shut-down", 0, 30),
  n("Level 1 · Safe Soil", "findRadius", 3.5, "How close you must walk to find a hidden mushroom", 2, 15, { int: false }),

  // ── Level 2 ──
  n("Level 2 · Signal Roots", "mishearBelow", 0.5, "Trust below which a mushroom mishears even plain words", 0, 1, { int: false }),
  n("Level 2 · Signal Roots", "l2PlainPoints", 5, "Points: plain words", -50, 100),
  n("Level 2 · Signal Roots", "l2JargonPenalty", 5, "Points lost: jargon", -50, 100),
  n("Level 2 · Signal Roots", "l2VaguePenalty", 3, "Points lost: vague words", -50, 100),
  n("Level 2 · Signal Roots", "l2CatchPoints", 8, "Points: correcting a misheard message", -50, 100),
  n("Level 2 · Signal Roots", "l2ConfirmPoints", 10, "Points: confirming a message heard right", -50, 100),
  n("Level 2 · Signal Roots", "l2WrongConfirmPenalty", 5, "Points lost: confirming a misheard message", -50, 100),
  n("Level 2 · Signal Roots", "l2NeedlessPenalty", 2, "Points lost: correcting a message heard right", -50, 100),
  n("Level 2 · Signal Roots", "l2DistortionEnergy", 2, "Energy lost per mistake that reached the Heartwood", 0, 30),

  // ── Level 3 ──
  n("Level 3 · Knot & Rot", "rotStart", 10, "Rot at the start, %", 0, 90),
  n("Level 3 · Knot & Rot", "rotPerSecond", 0.075, "Rot spread per second, % (0.075 from 10% = 20 minutes)", 0.02, 5, { int: false }),
  n("Level 3 · Knot & Rot", "rotJumpUnfair", 15, "Rot jump: “That's not fair”", 0, 50),
  n("Level 3 · Knot & Rot", "rotJumpSplit", 8, "Rot jump: “Just split it”", 0, 50),
  n("Level 3 · Knot & Rot", "rotJumpWalkAway", 12, "Rot jump: “Sort it out yourselves”", 0, 50),
  n("Level 3 · Knot & Rot", "guardedBelow", 0.5, "Trust below which a side needs asking twice", 0, 1, { int: false }),
  n("Level 3 · Knot & Rot", "l3NeedPoints", 10, "Points: a need shared", -50, 100),
  n("Level 3 · Knot & Rot", "l3BadPenalty", 5, "Points lost: attacking, splitting or walking away", -50, 100),
  n("Level 3 · Knot & Rot", "l3SpringPoints", 40, "Points: the accord that meets both needs", -50, 200),
  n("Level 3 · Knot & Rot", "l3PromiseBonus", 10, "Extra points: the broken promise was heard too", 0, 100),
  n("Level 3 · Knot & Rot", "l3HalfPoints", 20, "Points: split the pool", -50, 200),
  n("Level 3 · Knot & Rot", "l3EastPoints", 15, "Points: east roots take it all", -50, 200),
  n("Level 3 · Knot & Rot", "l3AttackEnergy", 5, "Energy lost per attack", 0, 30),
  n("Level 3 · Knot & Rot", "l3NoAccordEnergy", 10, "Energy lost if no accord is reached", 0, 50),

  // ── Level 4 ──
  n("Level 4 · Spore Logic", "testBudget", 5, "Tests available", 1, 10),
  n("Level 4 · Spore Logic", "shareBelow", 0.5, "Trust below which a mushroom keeps its reading", 0, 1, { int: false }),
  n("Level 4 · Spore Logic", "l4ReadingPoints", 5, "Points: a reading gathered", -50, 100),
  n("Level 4 · Spore Logic", "l4LookPoints", 4, "Points: a clue examined in the hollow", -50, 100),
  n("Level 4 · Spore Logic", "l4FoundPoints", 60, "Points for finding the cause (before tests are taken off)", 0, 200),
  n("Level 4 · Spore Logic", "l4FoundStep", 10, "…minus this for every test used", 0, 50),
  n("Level 4 · Spore Logic", "l4FoundMin", 10, "…but never less than this", 0, 100),
  n("Level 4 · Spore Logic", "l4SmallBonus", 5, "Extra points: found with a small test", 0, 50),
  n("Level 4 · Spore Logic", "l4BigMissPenalty", 10, "Points lost: a big test on the wrong cause", -50, 100),
  n("Level 4 · Spore Logic", "l4SmallMissPenalty", 2, "Points lost: a small test on the wrong cause", -50, 100),
  n("Level 4 · Spore Logic", "l4BigMissEnergy", 4, "Energy lost per big miss", 0, 30),

  // ── Level 5 ──
  n("Level 5 · Heartwood Accord", "longDarkSeconds", 1200, "Long Dark: seconds to reach the Heartwood", 30, 3600),
  n("Level 5 · Heartwood Accord", "darkStart", 0, "Long Dark at the start (0–1)", 0, 0.9, { int: false }),
  n("Level 5 · Heartwood Accord", "trustedAt", 0.8, "Trust at which a mushroom holds back the dark unasked", 0, 1, { int: false }),
  n("Level 5 · Heartwood Accord", "helperHeadStart", 0, "Dark held back at the start per trusting mushroom", 0, 0.2, { int: false }),
  n("Level 5 · Heartwood Accord", "helperSlow", 0, "Dark slowed per trusting mushroom (fraction; 0 keeps the clock at 20 minutes)", 0, 0.5, { int: false }),
  n("Level 5 · Heartwood Accord", "helperPushBack", 0.02, "Dark pushed back per trusting mushroom each time a task is done", 0, 0.2, { int: false }),
  n("Level 5 · Heartwood Accord", "darkRateFloor", 0.35, "Slowest the dark can be made to move (fraction)", 0.05, 1, { int: false }),
  n("Level 5 · Heartwood Accord", "tiredBelow", 30, "Energy below which the Elder is tired", 0, 100),
  n("Level 5 · Heartwood Accord", "tiredPace", 1.3, "How much faster the dark moves when tired", 1, 3, { int: false }),
  n("Level 5 · Heartwood Accord", "l5GoodPoints", 20, "Points: a good answer", -50, 100),
  n("Level 5 · Heartwood Accord", "l5OkPoints", 8, "Points: an OK answer", -50, 100),
  n("Level 5 · Heartwood Accord", "l5BadPoints", 0, "Points: a poor answer", -50, 100),
  n("Level 5 · Heartwood Accord", "l5GoodDark", -0.08, "Dark change: a good answer (negative pushes it back)", -0.5, 0.5, { int: false }),
  n("Level 5 · Heartwood Accord", "l5OkDark", 0, "Dark change: an OK answer", -0.5, 0.5, { int: false }),
  n("Level 5 · Heartwood Accord", "l5BadDark", 0.1, "Dark change: a poor answer", -0.5, 0.5, { int: false }),
  n("Level 5 · Heartwood Accord", "l5GoodLight", 0.25, "Heartwood light: a good answer", 0, 1, { int: false }),
  n("Level 5 · Heartwood Accord", "l5OkLight", 0.15, "Heartwood light: an OK answer", 0, 1, { int: false }),
  n("Level 5 · Heartwood Accord", "l5BadLight", 0.05, "Heartwood light: a poor answer", 0, 1, { int: false }),
  n("Level 5 · Heartwood Accord", "l5GoodEnergy", 4, "Energy cost: a good answer", 0, 50),
  n("Level 5 · Heartwood Accord", "l5OkEnergy", 8, "Energy cost: an OK answer", 0, 50),
  n("Level 5 · Heartwood Accord", "l5BadEnergy", 12, "Energy cost: a poor answer", 0, 50),
  n("Level 5 · Heartwood Accord", "shortcutPushBack", 0.05, "Extra dark pushed back by the shortcut root", 0, 0.5, { int: false }),
  n("Level 5 · Heartwood Accord", "restEnergy", 15, "Energy from pausing to celebrate", 0, 50),
  n("Level 5 · Heartwood Accord", "restDark", 0.04, "Dark gained while pausing", 0, 0.5, { int: false }),
  n("Level 5 · Heartwood Accord", "wakeBonus", 30, "Most bonus points for waking the Heartwood early", 0, 200),
];

const DEFAULTS = Object.fromEntries(TUNING_SPEC.map((s) => [s.key, s.value])) as Record<string, number>;
const SPEC = new Map(TUNING_SPEC.map((s) => [s.key, s]));

export type Tuning = {
  startHealth: number;
  levelHeal: number;
  disasterAt: number;
  disasterCost: number;
  blastAt: number;
  startTrust: number;
  startEnergy: number;
  bloomAt: number;
  recoverAt: number;
  relaxedPace: number;
  levelSeconds: number;
  mistakeWarnAt: number;
  gloomCarryMax: number;
  blightPerMistake: number;
  blightPerDisaster: number;
  blightHealGood: number;
  hideFindRadius: number;
  hintBelowSeconds: number;
  nudgeFromSeconds: number;
  nudgeEverySeconds: number;
  councilSeconds: number;
  silentSeconds: number;
  l1FirstTryPoints: number;
  l1RetryPoints: number;
  l1WaitPoints: number;
  l1ShutDownPenalty: number;
  searchBonus: number;
  l1DimEnergy: number;
  findRadius: number;
  mishearBelow: number;
  l2PlainPoints: number;
  l2JargonPenalty: number;
  l2VaguePenalty: number;
  l2CatchPoints: number;
  l2ConfirmPoints: number;
  l2WrongConfirmPenalty: number;
  l2NeedlessPenalty: number;
  l2DistortionEnergy: number;
  rotStart: number;
  rotPerSecond: number;
  rotJumpUnfair: number;
  rotJumpSplit: number;
  rotJumpWalkAway: number;
  guardedBelow: number;
  l3NeedPoints: number;
  l3BadPenalty: number;
  l3SpringPoints: number;
  l3PromiseBonus: number;
  l3HalfPoints: number;
  l3EastPoints: number;
  l3AttackEnergy: number;
  l3NoAccordEnergy: number;
  testBudget: number;
  shareBelow: number;
  l4ReadingPoints: number;
  l4LookPoints: number;
  l4FoundPoints: number;
  l4FoundStep: number;
  l4FoundMin: number;
  l4SmallBonus: number;
  l4BigMissPenalty: number;
  l4SmallMissPenalty: number;
  l4BigMissEnergy: number;
  longDarkSeconds: number;
  darkStart: number;
  trustedAt: number;
  helperHeadStart: number;
  helperSlow: number;
  helperPushBack: number;
  darkRateFloor: number;
  tiredBelow: number;
  tiredPace: number;
  l5GoodPoints: number;
  l5OkPoints: number;
  l5BadPoints: number;
  l5GoodDark: number;
  l5OkDark: number;
  l5BadDark: number;
  l5GoodLight: number;
  l5OkLight: number;
  l5BadLight: number;
  l5GoodEnergy: number;
  l5OkEnergy: number;
  l5BadEnergy: number;
  shortcutPushBack: number;
  restEnergy: number;
  restDark: number;
  wakeBonus: number;
};

/** The numbers in use right now. The rules read these; never keep a copy. */
export const T: Tuning = { ...(DEFAULTS as Tuning) };

/** The numbers as written in the code. */
export const defaultTuning = (): Tuning => ({ ...(DEFAULTS as Tuning) });

/**
 * Checks a set of numbers: unknown keys, non-numbers and values outside a number's limits are
 * reported and left out. Keys not given keep the defaults.
 */
export function cleanTuning(input: unknown): { tuning: Tuning; errors: string[] } {
  const tuning = defaultTuning();
  const errors: string[] = [];
  if (input === null || input === undefined) return { tuning, errors };
  if (typeof input !== "object" || Array.isArray(input))
    return { tuning, errors: ["tuning must be an object of key: number"] };
  for (const [k, v] of Object.entries(input)) {
    const s = SPEC.get(k);
    if (!s) errors.push(`unknown number: ${k}`);
    else if (typeof v !== "number" || !Number.isFinite(v)) errors.push(`not a number: ${k}`);
    else if (v < s.min || v > s.max) errors.push(`${k} must be between ${s.min} and ${s.max}`);
    else if (s.int && !Number.isInteger(v)) errors.push(`${k} must be a whole number`);
    else (tuning as Record<string, number>)[k] = v;
  }
  if (tuning.recoverAt > tuning.bloomAt) errors.push("recoverAt can't be above bloomAt");
  return { tuning, errors };
}

/**
 * Puts a version's numbers in place. Keys it doesn't give go back to the defaults; unknown keys
 * and bad values are skipped (older versions stored a read-only copy with other keys).
 */
export function applyTuning(input: Record<string, unknown> | null | undefined) {
  Object.assign(T, DEFAULTS);
  const skipped: string[] = [];
  for (const [k, v] of Object.entries(input ?? {})) {
    const s = SPEC.get(k);
    if (!s || typeof v !== "number" || !Number.isFinite(v) || v < s.min || v > s.max) skipped.push(k);
    else (T as unknown as Record<string, number>)[k] = v;
  }
  return { skipped };
}

/** Numbers that differ from the code's. */
export const changedTuning = (t: Record<string, unknown> | null | undefined) =>
  TUNING_SPEC.filter((s) => typeof t?.[s.key] === "number" && t[s.key] !== s.value).map((s) => s.key);

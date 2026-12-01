/**
 * Runs as the server keeps them, and the same run in the shape the game engine uses (`Run`).
 */
import "server-only";

import { and, asc, desc, eq } from "drizzle-orm";

import { forestOf } from "@/engine/grove/forest";
import { newRun, type LevelOutcome, type Run } from "@/engine/grove/run";
import { withContent } from "@/engine/grove/text";
import { db, schema } from "@/server/db";

import { HttpError } from "./errors";
import { contentDataFor } from "./texts";

const R = schema.groveRuns;
const LR = schema.groveLevelResults;
const RF = schema.groveReflections;

type Db = ReturnType<typeof db>;
/** A database or a transaction: both can run these queries. */
export type Q = Pick<Db, "select" | "insert" | "update" | "delete">;

export type RunRow = typeof R.$inferSelect;
type ResultRow = typeof LR.$inferSelect;

/** One finished level, as the engine sees it. */
export function outcomeOf(r: ResultRow, reflection?: string | null): LevelOutcome {
  return {
    level: r.level as LevelOutcome["level"],
    won: r.won,
    points: r.points,
    kind: r.kind as LevelOutcome["kind"],
    shadow: r.shadow,
    ...(r.badge ? { badge: r.badge } : {}),
    ...(reflection ? { reflection } : {}),
    summary: r.summary,
    skills: r.skills as LevelOutcome["skills"],
    carry: r.carry as LevelOutcome["carry"],
    heart: { gain: r.heartGain, lost: r.heartLost, disasters: r.disasters },
  };
}

/** The engine's Run, from the run row and its level results. */
export function toRun(row: RunRow, results: LevelOutcome[]): Run {
  return {
    version: 1,
    id: row.id,
    startedAt: row.startedAt.getTime(),
    relaxed: row.relaxed,
    level: row.level,
    results: [...results].sort((a, b) => a.level - b.level),
    trust: row.trust as Run["trust"],
    clues: row.clues as Run["clues"],
    shortcut: row.shortcut,
    accord: row.accord,
    causeFound: row.causeFound,
    energy: row.energy,
    health: row.health,
    growthBonus: row.growthBonus,
    perks: row.perks,
    ...(row.ending ? { ending: row.ending } : {}),
    contentVersion: row.contentVersionId,
    seed: row.seed,
    forest: forestOf({ forest: (row.forest ?? undefined) as Run["forest"] }),
  };
}

/** The run's columns, from the engine's Run. */
export const columnsOf = (r: Run) => ({
  relaxed: r.relaxed,
  level: r.level,
  trust: r.trust,
  clues: r.clues,
  shortcut: r.shortcut,
  accord: r.accord,
  causeFound: r.causeFound,
  energy: Math.round(r.energy),
  health: Math.round(r.health ?? 20),
  growthBonus: r.growthBonus,
  perks: r.perks ?? [],
  forest: forestOf(r),
  ending: r.ending ?? null,
});

export async function resultsOf(q: Q, runId: string): Promise<LevelOutcome[]> {
  const rows = await q
    .select({ r: LR, reflection: RF.text })
    .from(LR)
    .leftJoin(RF, and(eq(RF.runId, LR.runId), eq(RF.level, LR.level)))
    .where(eq(LR.runId, runId))
    .orderBy(asc(LR.level));
  return rows.map(({ r, reflection }) => outcomeOf(r, reflection));
}

/** The player's run (any status), or 404. `lock` holds it for the rest of a transaction. */
export async function runFor(q: Q, userId: string, runId: string, lock = false) {
  const base = q
    .select()
    .from(R)
    .where(and(eq(R.id, runId), eq(R.userId, userId)))
    .limit(1);
  const [row] = lock ? await base.for("update") : await base;
  if (!row) throw new HttpError(404, "No such run.");
  return row;
}

export async function activeRunFor(q: Q, userId: string, runId: string, lock = false) {
  const row = await runFor(q, userId, runId, lock);
  if (row.status !== "active") throw new HttpError(409, "This run is over.");
  return row;
}

/** The player's run in progress: active, or finished but not yet replaced by a new one. */
export async function currentRun(q: Q, userId: string) {
  const [row] = await q
    .select()
    .from(R)
    .where(and(eq(R.userId, userId)))
    .orderBy(desc(R.startedAt))
    .limit(1);
  if (!row || row.status === "abandoned") return null;
  return toRun(row, await resultsOf(q, row.id));
}

export async function latestContentVersion(q: Q) {
  const cv = schema.contentVersions;
  const [v] = await q
    .select({ id: cv.id })
    .from(cv)
    .where(eq(cv.status, "published"))
    .orderBy(desc(cv.id))
    .limit(1);
  return v?.id ?? null;
}

/** Starts a new run, closing any the player still has open. */
export async function createRun(q: Q, userId: string, relaxed: boolean) {
  await q
    .update(R)
    .set({ status: "abandoned", endedAt: new Date() })
    .where(and(eq(R.userId, userId), eq(R.status, "active")));
  const contentVersionId = await latestContentVersion(q);
  // Starting trust, energy and health come from the version's numbers; the seed deals this
  // run's layout.
  const content = await contentDataFor(contentVersionId, q);
  const fresh = withContent(content, () => newRun(relaxed));
  // The run keeps the player's organisation as it is now.
  const [me] = await q
    .select({ orgId: schema.users.orgId })
    .from(schema.users)
    .where(eq(schema.users.id, userId))
    .limit(1);
  const [row] = await q
    .insert(R)
    .values({
      userId,
      contentVersionId,
      seed: fresh.seed ?? null,
      orgId: me?.orgId ?? null,
      ...columnsOf(fresh),
    })
    .returning();
  return toRun(row, []);
}

/**
 * The shared leaderboard in Postgres: one line per player, their best run, healthiest tree
 * first. Lines are written by the server when a level is completed (complete.ts), never by the
 * browser, so the board shows only what the server worked out itself.
 */
import "server-only";

import { desc, eq, gt, sql } from "drizzle-orm";

import { groveScore, healthOf, type Run } from "@/engine/grove/run";
import { db, schema } from "@/server/db";

import type { Q } from "./runs";

const L = schema.leaderboardEntries;
const MAX_LIMIT = 50;

/** Healthiest tree first; then more levels done; then points (which never pass 9,999). */
export const rankKey = (health: number, levels: number, score: number) =>
  health * 100_000 + levels * 10_000 + Math.min(9_999, score);

/** The run in play always updates its own line; a different run only replaces a worse one. */
export async function recordStanding(q: Q, userId: string, displayName: string, run: Run) {
  const score = Math.min(9_999, Math.max(0, groveScore(run).base));
  const health = healthOf(run);
  const levels = run.results.length;
  const key = rankKey(health, levels, score);
  const values = {
    userId,
    runId: run.id,
    displayName,
    score,
    health,
    levels,
    ending: run.ending ?? null,
    rankKey: key,
    updatedAt: new Date(),
  };
  await q
    .insert(L)
    .values(values)
    .onConflictDoUpdate({
      target: L.userId,
      set: values,
      setWhere: sql`${L.runId} = ${run.id} or ${L.rankKey} <= ${key}`,
    });
}

/** The same shape the browser's board already reads (components/mycelia/leaderboard.ts). */
const entryOf = (e: typeof L.$inferSelect, deviceId: string | null) => ({
  playerId: deviceId ?? e.userId,
  runId: e.runId,
  name: e.displayName,
  score: e.score,
  health: e.health,
  levels: e.levels,
  ending: e.ending,
  at: e.updatedAt.getTime(),
});

export async function standings(limit: number, deviceId: string | null) {
  const n = Math.max(1, Math.min(MAX_LIMIT, Math.round(limit) || 10));
  const u = schema.users;
  const top = await db()
    .select({ e: L, deviceId: u.deviceId })
    .from(L)
    .innerJoin(u, eq(u.id, L.userId))
    .orderBy(desc(L.rankKey), L.updatedAt)
    .limit(n);
  let you = null;
  if (deviceId) {
    const [mine] = await db()
      .select({ e: L })
      .from(L)
      .innerJoin(u, eq(u.id, L.userId))
      .where(eq(u.deviceId, deviceId))
      .limit(1);
    if (mine) {
      const [{ ahead }] = await db()
        .select({ ahead: sql<number>`count(*)::int` })
        .from(L)
        .where(gt(L.rankKey, mine.e.rankKey));
      you = { rank: ahead + 1, entry: entryOf(mine.e, deviceId) };
    }
  }
  return {
    configured: true,
    top: top.map((r) => entryOf(r.e, r.deviceId)),
    you,
  };
}

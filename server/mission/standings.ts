/** The per-game leaderboard for mission games, written only by the server when a run finishes. */
import "server-only";

import { and, desc, eq, gt } from "drizzle-orm";

import type { MissionGame } from "@/engine/summit/sync";
import { db, schema } from "@/server/db";

const S = schema.missionStandings;
const U = schema.users;

const entryOf = (e: typeof S.$inferSelect) => ({
  name: e.displayName,
  outcome: e.outcome,
  objectives: e.objectives,
  vitals: e.vitals,
  at: e.updatedAt.getTime(),
});

export async function missionStandings(game: MissionGame, limit: number, deviceId: string | null) {
  const n = Math.max(1, Math.min(50, Math.round(limit) || 10));
  const top = await db().select().from(S).where(eq(S.gameId, game)).orderBy(desc(S.rankKey), S.updatedAt).limit(n);
  let you = null;
  if (deviceId) {
    const [mine] = await db()
      .select({ e: S })
      .from(S)
      .innerJoin(U, eq(U.id, S.userId))
      .where(and(eq(S.gameId, game), eq(U.deviceId, deviceId)))
      .limit(1);
    if (mine) {
      const ahead = await db().$count(S, and(eq(S.gameId, game), gt(S.rankKey, mine.e.rankKey)));
      you = { rank: ahead + 1, entry: entryOf(mine.e) };
    }
  }
  return { configured: true, top: top.map(entryOf), you };
}

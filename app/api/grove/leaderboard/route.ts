/** GET /api/grove/leaderboard?limit=&playerId=: the shared board from Postgres. */
import { json, openHandler } from "@/server/grove/http";
import { standings } from "@/server/grove/leaderboard";

export const GET = openHandler(async (req) => {
  const q = req.nextUrl.searchParams;
  return json(await standings(Number(q.get("limit")) || 10, q.get("playerId")));
});

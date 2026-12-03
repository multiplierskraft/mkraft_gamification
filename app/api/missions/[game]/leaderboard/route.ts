/** GET /api/missions/:game/leaderboard?limit=10: best finished run per player. */
import { json, openHandler } from "@/server/grove/http";
import { PLAYER_COOKIE } from "@/server/grove/identity";
import { gameParam } from "@/server/mission/params";
import { missionStandings } from "@/server/mission/standings";

export const GET = openHandler(async (req) => {
  const game = gameParam(req.nextUrl.pathname.split("/")[3]);
  const limit = Number(req.nextUrl.searchParams.get("limit") ?? 10);
  return json(await missionStandings(game, limit, req.cookies.get(PLAYER_COOKIE)?.value ?? null));
});

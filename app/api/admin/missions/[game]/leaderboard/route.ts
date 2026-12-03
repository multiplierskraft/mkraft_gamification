/** GET /api/admin/missions/:game/leaderboard?limit=200 */
import { adminHandler } from "@/server/grove/admin";
import { json } from "@/server/grove/http";
import { missionBoard } from "@/server/mission/admin";
import { gameParam } from "@/server/mission/params";

export const GET = adminHandler<{ game: string }>(async (req, p) =>
  json(await missionBoard(gameParam(p.game), Math.min(500, Math.max(1, Number(req.nextUrl.searchParams.get("limit")) || 200)))),
);

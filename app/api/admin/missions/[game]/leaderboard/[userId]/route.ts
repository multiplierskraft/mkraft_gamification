/** DELETE /api/admin/missions/:game/leaderboard/:userId: takes a player off this game's board. */
import { adminHandler } from "@/server/grove/admin";
import { json, uuidParam } from "@/server/grove/http";
import { missionBoardRemove } from "@/server/mission/admin";
import { gameParam } from "@/server/mission/params";

export const DELETE = adminHandler<{ game: string; userId: string }>(async (_req, p) =>
  json(await missionBoardRemove(gameParam(p.game), uuidParam(p.userId))),
);

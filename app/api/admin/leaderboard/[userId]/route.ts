/** DELETE /api/admin/leaderboard/:userId: take a line off the board (it comes back if they play again). */
import { adminHandler, removeFromBoard } from "@/server/grove/admin";
import { json, uuidParam } from "@/server/grove/http";

export const DELETE = adminHandler<{ userId: string }>(async (_req, p) =>
  json(await removeFromBoard(uuidParam(p.userId))),
);

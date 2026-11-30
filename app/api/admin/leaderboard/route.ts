/** GET /api/admin/leaderboard?limit= */
import { adminHandler, board } from "@/server/grove/admin";
import { json } from "@/server/grove/http";

export const GET = adminHandler(async (req) => {
  const limit = Math.min(500, Math.max(1, Number(req.nextUrl.searchParams.get("limit")) || 100));
  return json(await board(limit));
});

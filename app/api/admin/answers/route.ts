/** GET /api/admin/answers?level=: how often each answer was chosen, per question. */
import { adminHandler, answers } from "@/server/grove/admin";
import { json } from "@/server/grove/http";

export const GET = adminHandler(async (req) => {
  const level = Number(req.nextUrl.searchParams.get("level")) || null;
  return json(await answers(level && level >= 1 && level <= 5 ? level : null));
});

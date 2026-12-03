/** GET /api/missions/medallions: medallions earned in any mission game (shared across games). */
import { handler, json } from "@/server/grove/http";
import { medallionsOf } from "@/server/mission/runs";

export const GET = handler(async (_req, me) => json({ unlocked: await medallionsOf(me) }));

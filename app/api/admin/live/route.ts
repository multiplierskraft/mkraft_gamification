/** GET /api/admin/live?game=grove|summit|orbit: open pauses, and everyone playing a level now (for the Live tab). */
import { adminHandler } from "@/server/grove/admin";
import { json } from "@/server/grove/http";
import { liveGame, liveState } from "@/server/grove/live";

export const GET = adminHandler(async (req) => json(await liveState(liveGame(req.nextUrl.searchParams.get("game")))));

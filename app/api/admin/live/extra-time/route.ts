/** POST /api/admin/live/extra-time { attemptId, seconds }: more time on the level being played. */
import { adminHandler } from "@/server/grove/admin";
import { body, json } from "@/server/grove/http";
import { giveExtraTime } from "@/server/grove/live";

export const POST = adminHandler(async (req) => json(await giveExtraTime(await body(req))));

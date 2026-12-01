/** GET /api/admin/live: open pauses, and everyone playing a level now (for the Live tab). */
import { adminHandler } from "@/server/grove/admin";
import { json } from "@/server/grove/http";
import { liveState } from "@/server/grove/live";

export const GET = adminHandler(async () => json(await liveState()));

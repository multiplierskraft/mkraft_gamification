/** GET /api/admin/content/versions: every content version, newest first. */
import { adminHandler, versions } from "@/server/grove/admin";
import { json } from "@/server/grove/http";

export const GET = adminHandler(async () => json(await versions()));

/** GET /api/admin/stats: the overview numbers. */
import { adminHandler, stats } from "@/server/grove/admin";
import { json } from "@/server/grove/http";

export const GET = adminHandler(async () => json(await stats()));

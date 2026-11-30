/** GET /api/admin/check: 200 when the admin token is right, with what's switched on. */
import { adminHandler } from "@/server/grove/admin";
import { json } from "@/server/grove/http";
import { summaryConfigured } from "@/server/grove/summary";

export const GET = adminHandler(async () => json({ ok: true, aiSummaries: summaryConfigured() }));

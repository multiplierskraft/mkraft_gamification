/** POST /api/admin/live/resume { scope, orgId?, userId? }: end that pause. */
import { adminHandler } from "@/server/grove/admin";
import { body, json } from "@/server/grove/http";
import { resume } from "@/server/grove/live";

export const POST = adminHandler(async (req) => json(await resume(await body(req))));

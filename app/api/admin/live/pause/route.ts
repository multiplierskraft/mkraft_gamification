/** POST /api/admin/live/pause { scope: "all" | "org" | "user", orgId?, userId? }: pause play. */
import { adminHandler } from "@/server/grove/admin";
import { body, json } from "@/server/grove/http";
import { pause } from "@/server/grove/live";

export const POST = adminHandler(async (req) => json(await pause(await body(req))));

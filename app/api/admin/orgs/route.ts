/**
 * GET  /api/admin/orgs?game=            every organisation, with its players and runs in that game
 * POST /api/admin/orgs { name, code? }   create one (a code is made from the name if not given)
 */
import { adminHandler } from "@/server/grove/admin";
import { body, json } from "@/server/grove/http";
import { createOrg, listOrgsFor } from "@/server/grove/orgs";
import { liveGame } from "@/server/grove/live";

export const GET = adminHandler(async (req) => json(await listOrgsFor(liveGame(req.nextUrl.searchParams.get("game")))));
export const POST = adminHandler(async (req) => json(await createOrg(await body(req)), 201));

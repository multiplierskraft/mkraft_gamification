/**
 * GET  /api/admin/orgs                   every organisation, with players and runs
 * POST /api/admin/orgs { name, code? }   create one (a code is made from the name if not given)
 */
import { adminHandler } from "@/server/grove/admin";
import { body, json } from "@/server/grove/http";
import { createOrg, listOrgs } from "@/server/grove/orgs";

export const GET = adminHandler(async () => json(await listOrgs()));
export const POST = adminHandler(async (req) => json(await createOrg(await body(req)), 201));

/** POST /api/admin/missions/runs/:runId/abandon: ends an active run (the player can start again). */
import { adminHandler } from "@/server/grove/admin";
import { json, uuidParam } from "@/server/grove/http";
import { missionAbandon } from "@/server/mission/admin";

export const POST = adminHandler<{ runId: string }>(async (_req, p) => json(await missionAbandon(uuidParam(p.runId))));

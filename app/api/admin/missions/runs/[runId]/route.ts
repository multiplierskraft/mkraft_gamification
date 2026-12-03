/** GET /api/admin/missions/runs/:runId: one mission run in full (state, talks, AI use). */
import { adminHandler } from "@/server/grove/admin";
import { json, uuidParam } from "@/server/grove/http";
import { missionRunDetail } from "@/server/mission/admin";

export const GET = adminHandler<{ runId: string }>(async (_req, p) => json(await missionRunDetail(uuidParam(p.runId))));

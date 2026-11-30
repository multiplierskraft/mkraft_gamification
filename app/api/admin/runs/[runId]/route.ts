/** GET /api/admin/runs/:runId: the full report data, attempts and AI summary. */
import { adminHandler, runDetail } from "@/server/grove/admin";
import { json, uuidParam } from "@/server/grove/http";

export const GET = adminHandler<{ runId: string }>(async (_req, p) =>
  json(await runDetail(uuidParam(p.runId))),
);

/** POST /api/admin/runs/:runId/abandon: close a stuck run (the player starts a new one). */
import { adminAbandonRun, adminHandler } from "@/server/grove/admin";
import { json, uuidParam } from "@/server/grove/http";

export const POST = adminHandler<{ runId: string }>(async (_req, p) =>
  json(await adminAbandonRun(uuidParam(p.runId))),
);

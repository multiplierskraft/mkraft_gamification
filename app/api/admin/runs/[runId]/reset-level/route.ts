/** POST /api/admin/runs/:runId/reset-level: start the player's current level again (other levels are kept). */
import { adminHandler, adminResetLevel } from "@/server/grove/admin";
import { json, uuidParam } from "@/server/grove/http";

export const POST = adminHandler<{ runId: string }>(async (_req, p) =>
  json(await adminResetLevel(uuidParam(p.runId))),
);

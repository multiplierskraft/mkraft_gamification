/**
 * GET /api/grove/runs/:runId/report-data: every question asked and every answer given, level
 * by level, with scores and reflections. The input for the AI-written report summary.
 */
import { handler, json, uuidParam } from "@/server/grove/http";
import { reportData } from "@/server/grove/report";

export const GET = handler<{ runId: string }>(async (_req, me, p) =>
  json(await reportData(me, uuidParam(p.runId))),
);

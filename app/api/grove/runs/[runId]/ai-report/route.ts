/**
 * GET  /api/grove/runs/:runId/ai-report  the run's latest AI summary, or 204
 * POST /api/grove/runs/:runId/ai-report  write it (once the run is finished): Claude reads the
 *                                        run's report data and writes a personal debrief. A
 *                                        summary already written for the same data is reused.
 */
import { db } from "@/server/db";
import { handler, HttpError, json, uuidParam } from "@/server/grove/http";
import { latestAiReport } from "@/server/grove/report";
import { runFor } from "@/server/grove/runs";
import { summarise } from "@/server/grove/summary";

// Writing a summary takes Claude a little while.
export const maxDuration = 120;

export const GET = handler<{ runId: string }>(async (_req, me, p) => {
  const r = await latestAiReport(me, uuidParam(p.runId));
  return r ? json(r) : new Response(null, { status: 204 });
});

export const POST = handler<{ runId: string }>(async (_req, me, p) => {
  const row = await runFor(db(), me.id, uuidParam(p.runId));
  if (row.level <= 5) throw new HttpError(409, "The summary is written when the run is finished.");
  const { report, reused } = await summarise(row, me.displayName);
  return json({ ...report, reused }, reused ? 200 : 201);
});

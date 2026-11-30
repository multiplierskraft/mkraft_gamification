/** POST /api/grove/runs/:runId/levels/:n/attempts: start a level. Only the next level. */
import { startAttempt } from "@/server/grove/attempts";
import { handler, json, uuidParam } from "@/server/grove/http";

export const POST = handler<{ runId: string; n: string }>(async (_req, me, p) =>
  json(await startAttempt(me, uuidParam(p.runId), Number(p.n)), 201),
);

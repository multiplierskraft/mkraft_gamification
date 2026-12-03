/** POST /api/missions/runs/:runId/abandon */
import { handler, json, uuidParam } from "@/server/grove/http";
import { abandonRun } from "@/server/mission/runs";

export const POST = handler<{ runId: string }>(async (_req, me, p) => {
  await abandonRun(me, uuidParam(p.runId));
  return json({ ok: true });
});

/** POST /api/grove/runs/:runId/abandon: start over. The run stays as history. */
import { abandonRun } from "@/server/grove/actions";
import { handler, json, uuidParam } from "@/server/grove/http";

export const POST = handler<{ runId: string }>(async (_req, me, p) =>
  json(await abandonRun(me, uuidParam(p.runId))),
);

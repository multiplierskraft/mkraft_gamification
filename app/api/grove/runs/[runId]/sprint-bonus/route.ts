/** POST /api/grove/runs/:runId/sprint-bonus: +5 Growth, once per run. */
import { claimSprintBonus } from "@/server/grove/actions";
import { handler, json, uuidParam } from "@/server/grove/http";

export const POST = handler<{ runId: string }>(async (_req, me, p) =>
  json(await claimSprintBonus(me, uuidParam(p.runId))),
);

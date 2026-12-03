/**
 * POST /api/missions/runs/:runId/actions { seq, actions }: a batch of the player's actions.
 * Replies { seq, checksum, status }; 409 with the server's run when out of step.
 */
import { body, handler, json, uuidParam } from "@/server/grove/http";
import { applyBatch } from "@/server/mission/runs";

export const POST = handler<{ runId: string }>(async (req, me, p) => {
  const b = await body<{ seq?: unknown; actions?: unknown }>(req);
  return json(await applyBatch(me, uuidParam(p.runId), Number(b.seq), b.actions));
});

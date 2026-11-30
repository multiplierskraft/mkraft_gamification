/** POST /api/grove/runs/:runId/perks/:perkId: a hidden find, once per run. */
import { collectPerk } from "@/server/grove/actions";
import { handler, json, uuidParam } from "@/server/grove/http";

export const POST = handler<{ runId: string; perkId: string }>(async (_req, me, p) =>
  json(await collectPerk(me, uuidParam(p.runId), p.perkId)),
);

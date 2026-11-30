/** PATCH /api/grove/runs/:runId { relaxed }: only before the first level is finished. */
import { setRelaxed } from "@/server/grove/actions";
import { body, handler, json, uuidParam } from "@/server/grove/http";

export const PATCH = handler<{ runId: string }>(async (req, me, p) =>
  json(await setRelaxed(me, uuidParam(p.runId), await body(req))),
);

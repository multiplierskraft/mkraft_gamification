/** POST /api/grove/attempts/:attemptId/events { events: [{ seq, type, payload, clientTs }] } */
import { addEvents } from "@/server/grove/attempts";
import { body, handler, json, uuidParam } from "@/server/grove/http";

export const POST = handler<{ attemptId: string }>(async (req, me, p) =>
  json(await addEvents(me, uuidParam(p.attemptId), await body(req))),
);

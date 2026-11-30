/**
 * POST /api/grove/attempts/:attemptId/complete { reflection?, endTs?, clientOutcome? }
 * The server replays the level, decides the outcome and saves everything in one transaction.
 */
import { completeAttempt } from "@/server/grove/attempts";
import { body, handler, json, uuidParam } from "@/server/grove/http";

export const POST = handler<{ attemptId: string }>(async (req, me, p) =>
  json(await completeAttempt(me, uuidParam(p.attemptId), await body(req))),
);

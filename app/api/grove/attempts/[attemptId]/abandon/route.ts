/** POST /api/grove/attempts/:attemptId/abandon: the player left the level. */
import { abandonAttempt } from "@/server/grove/attempts";
import { handler, json, uuidParam } from "@/server/grove/http";

export const POST = handler<{ attemptId: string }>(async (_req, me, p) =>
  json(await abandonAttempt(me, uuidParam(p.attemptId))),
);

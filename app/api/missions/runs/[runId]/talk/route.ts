/**
 * POST /api/missions/runs/:runId/talk { char, message }: one message in an open 1:1. Replies
 * with the character's answer and `talkTurnId`, which the next MEETING_TURN action carries.
 */
import { body, handler, json, uuidParam } from "@/server/grove/http";
import { talkForRun } from "@/server/mission/conversation";

export const POST = handler<{ runId: string }>(async (req, me, p) => {
  const b = await body<{ char?: unknown; message?: unknown }>(req);
  return json(await talkForRun(me, uuidParam(p.runId), b.char, b.message));
});

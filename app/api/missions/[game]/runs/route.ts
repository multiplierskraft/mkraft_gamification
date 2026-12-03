/**
 * POST /api/missions/:game/runs { crew?, replace? }: starts a run of a mission game (summit,
 * orbit). The server picks the seed; 409 with { runId } if one is going and replace isn't set.
 */
import { body, handler, json } from "@/server/grove/http";
import { gameParam } from "@/server/mission/params";
import { startRun, toClient } from "@/server/mission/runs";

export const POST = handler<{ game: string }>(async (req, me, p) => {
  const b = await body<{ crew?: unknown; replace?: unknown }>(req);
  return json(toClient(await startRun(me, gameParam(p.game), b.crew === true, b.replace === true)), 201);
});

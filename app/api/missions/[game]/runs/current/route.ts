/** GET /api/missions/:game/runs/current: the player's run in progress (204 if none). */
import { handler, json } from "@/server/grove/http";
import { gameParam } from "@/server/mission/params";
import { currentRun, toClient } from "@/server/mission/runs";

export const GET = handler<{ game: string }>(async (_req, me, p) => {
  const row = await currentRun(me, gameParam(p.game));
  return row ? json(toClient(row)) : new Response(null, { status: 204 });
});

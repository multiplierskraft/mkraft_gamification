/** GET /api/missions/:game/medallions: the medallions this player earned in this game. */
import { handler, json } from "@/server/grove/http";
import { gameParam } from "@/server/mission/params";
import { medallionsOf } from "@/server/mission/runs";

export const GET = handler<{ game: string }>(async (_req, me, p) =>
  json({ unlocked: await medallionsOf(me, gameParam(p.game)) }),
);

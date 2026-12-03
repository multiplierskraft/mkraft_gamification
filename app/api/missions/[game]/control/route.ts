/**
 * GET /api/missions/:game/control: asked every few seconds while a mission is played. Is play
 * paused for this player by a facilitator (everyone, their organisation, or them)? { paused, by }
 */
import { handler, json } from "@/server/grove/http";
import { missionControlFor } from "@/server/grove/live";
import { gameParam } from "@/server/mission/params";

export const GET = handler<{ game: string }>(async (_req, me, p) =>
  json(await missionControlFor(me, gameParam(p.game))),
);

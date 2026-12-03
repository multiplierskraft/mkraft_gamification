/** GET /api/admin/missions/:game/stats: overview numbers and AI spend for summit or orbit. */
import { adminHandler } from "@/server/grove/admin";
import { json } from "@/server/grove/http";
import { missionStats } from "@/server/mission/admin";
import { gameParam } from "@/server/mission/params";

export const GET = adminHandler<{ game: string }>(async (_req, p) => json(await missionStats(gameParam(p.game))));

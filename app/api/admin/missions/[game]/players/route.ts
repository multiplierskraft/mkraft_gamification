/** GET /api/admin/missions/:game/players?q=&org=&limit=&offset=  (org: id, 0 = none) */
import { adminHandler } from "@/server/grove/admin";
import { json } from "@/server/grove/http";
import { missionPlayers } from "@/server/mission/admin";
import { gameParam } from "@/server/mission/params";

export const GET = adminHandler<{ game: string }>(async (req, p) => {
  const s = req.nextUrl.searchParams;
  return json(
    await missionPlayers(gameParam(p.game), {
      search: s.get("q")?.trim() || null,
      org: s.get("org") ? Number(s.get("org")) || 0 : null,
      limit: Math.min(200, Math.max(1, Number(s.get("limit")) || 50)),
      offset: Math.max(0, Number(s.get("offset")) || 0),
    }),
  );
});

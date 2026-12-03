/** GET /api/admin/missions/:game/export: every run of the game as CSV. */
import { adminHandler } from "@/server/grove/admin";
import { missionRunsCsv } from "@/server/mission/admin";
import { gameParam } from "@/server/mission/params";

export const GET = adminHandler<{ game: string }>(async (_req, p) => {
  const game = gameParam(p.game);
  return new Response(await missionRunsCsv(game), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${game}-runs-${new Date().toISOString().slice(0, 10)}.csv"`,
      "Cache-Control": "no-store",
    },
  });
});

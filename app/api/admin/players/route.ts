/** GET /api/admin/players?q=&org=&limit=&offset=  (org: an organisation id, 0 = none) */
import { adminHandler, players } from "@/server/grove/admin";
import { json } from "@/server/grove/http";

export const GET = adminHandler(async (req) => {
  const p = req.nextUrl.searchParams;
  const limit = Math.min(200, Math.max(1, Number(p.get("limit")) || 50));
  const offset = Math.max(0, Number(p.get("offset")) || 0);
  const org = p.get("org");
  return json(await players(p.get("q")?.trim() ?? "", limit, offset, org === null || org === "" ? null : Number(org) || 0));
});

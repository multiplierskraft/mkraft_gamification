/** GET /api/admin/runs?status=&q=&org=&limit=&offset=  (org: an organisation id, 0 = none) */
import { adminHandler, runs } from "@/server/grove/admin";
import { json } from "@/server/grove/http";

export const GET = adminHandler(async (req) => {
  const p = req.nextUrl.searchParams;
  return json(
    await runs({
      status: p.get("status"),
      search: p.get("q")?.trim() || null,
      org: p.get("org") ? Number(p.get("org")) || 0 : null,
      limit: Math.min(200, Math.max(1, Number(p.get("limit")) || 50)),
      offset: Math.max(0, Number(p.get("offset")) || 0),
    }),
  );
});

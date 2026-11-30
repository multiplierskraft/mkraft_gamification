/** GET /api/admin/export/decisions: every recorded answer as CSV. */
import { adminHandler, decisionsCsv } from "@/server/grove/admin";

export const GET = adminHandler(
  async () =>
    new Response(await decisionsCsv(), {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="grove-decisions-${new Date().toISOString().slice(0, 10)}.csv"`,
        "Cache-Control": "no-store",
      },
    }),
);

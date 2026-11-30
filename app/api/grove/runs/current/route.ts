/** GET /api/grove/runs/current: the player's run, or 204 when there isn't one. */
import { db } from "@/server/db";
import { handler, json } from "@/server/grove/http";
import { currentRun } from "@/server/grove/runs";

export const GET = handler(async (_req, me) => {
  const run = await currentRun(db(), me.id);
  return run ? json(run) : new Response(null, { status: 204 });
});

/**
 * POST /api/admin/runs/:runId/summary { fresh? }: write the run's AI summary (any run with at
 * least one level finished). `fresh: true` writes a new one even if the data hasn't changed.
 */
import { eq } from "drizzle-orm";

import { db, schema } from "@/server/db";
import { adminHandler } from "@/server/grove/admin";
import { body, HttpError, json, uuidParam } from "@/server/grove/http";
import { summarise } from "@/server/grove/summary";

export const maxDuration = 120;

export const POST = adminHandler<{ runId: string }>(async (req, p) => {
  const b = await body<{ fresh?: unknown }>(req);
  const R = schema.groveRuns;
  const U = schema.users;
  const [row] = await db()
    .select({ run: R, player: U.displayName })
    .from(R)
    .innerJoin(U, eq(U.id, R.userId))
    .where(eq(R.id, uuidParam(p.runId)))
    .limit(1);
  if (!row) throw new HttpError(404, "No such run.");
  const { report, reused } = await summarise(row.run, row.player, { fresh: b.fresh === true });
  return json({ ...report, reused }, reused ? 200 : 201);
});

/** POST /api/grove/runs { relaxed? }: a new run. Any run still open is kept as abandoned. */
import { db } from "@/server/db";
import { body, handler, json } from "@/server/grove/http";
import { createRun } from "@/server/grove/runs";

export const POST = handler(async (req, me) => {
  const b = await body<{ relaxed?: unknown }>(req);
  const run = await db().transaction((tx) => createRun(tx, me.id, b.relaxed === true));
  return json(run, 201);
});

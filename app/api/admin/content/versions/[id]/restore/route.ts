/** POST /api/admin/content/versions/:id/restore: publish an older version's words again. */
import { adminHandler, restoreVersion } from "@/server/grove/admin";
import { HttpError, json } from "@/server/grove/http";

export const POST = adminHandler<{ id: string }>(async (_req, p) => {
  const id = Number(p.id);
  if (!Number.isInteger(id) || id < 1) throw new HttpError(404, "No such version.");
  return json(await restoreVersion(id), 201);
});

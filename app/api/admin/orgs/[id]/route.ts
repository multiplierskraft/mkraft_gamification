/** PATCH /api/admin/orgs/:id { name }: rename an organisation (its code stays). */
import { adminHandler } from "@/server/grove/admin";
import { body, HttpError, json } from "@/server/grove/http";
import { updateOrg } from "@/server/grove/orgs";

export const PATCH = adminHandler<{ id: string }>(async (req, p) => {
  const id = Number(p.id);
  if (!Number.isInteger(id) || id < 1) throw new HttpError(404, "No such organisation.");
  return json(await updateOrg(id, await body(req)));
});

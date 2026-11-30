/** GET /api/orgs?code=ACME-24: is this an organisation code? { code, name }, or 404. */
import { HttpError, json, openHandler } from "@/server/grove/http";
import { orgByCode } from "@/server/grove/orgs";

export const GET = openHandler(async (req) => {
  const o = await orgByCode(req.nextUrl.searchParams.get("code"));
  if (!o) throw new HttpError(404, "We don't know that organisation code. Check it with your facilitator.");
  return json({ code: o.code, name: o.name });
});

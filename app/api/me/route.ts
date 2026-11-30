/**
 * GET   /api/me: who this browser is, and their organisation.
 * PATCH /api/me { name?, orgCode? }: the name on the board and report; join an organisation by
 *       its code ("" or null leaves it). Unknown codes are refused with 404.
 */
import { rename } from "@/server/grove/actions";
import { body, handler, HttpError, json } from "@/server/grove/http";
import { orgOf, setOrg } from "@/server/grove/orgs";

export const GET = handler(async (_req, me) => {
  const org = await orgOf(me);
  return json({
    configured: true,
    id: me.id,
    displayName: me.displayName,
    org: org && { code: org.code, name: org.name },
  });
});

export const PATCH = handler(async (req, me) => {
  const b = await body<{ name?: unknown; orgCode?: unknown }>(req);
  if (b.name === undefined && !("orgCode" in b)) throw new HttpError(400, "Send name, orgCode, or both.");
  // The organisation first: an unknown code refuses the whole change.
  const org = "orgCode" in b ? await setOrg(me, b.orgCode) : undefined;
  const named = b.name !== undefined ? await rename(me, b) : { id: me.id, displayName: me.displayName };
  return json({ ...named, ...(org !== undefined ? { org } : {}) });
});

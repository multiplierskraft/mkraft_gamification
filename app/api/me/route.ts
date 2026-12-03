/**
 * GET   /api/me: who this browser is: name, email and organisation.
 * PATCH /api/me { name?, email?, orgCode? }: the player's details, asked by every game before
 *       it starts (all three are required there). Players and organisations are shared by the
 *       games. Unknown organisation codes are refused with 404, bad emails with 400.
 */
import { eq } from "drizzle-orm";

import { db, schema } from "@/server/db";
import { rename } from "@/server/grove/actions";
import { body, handler, HttpError, json } from "@/server/grove/http";
import { cleanEmail } from "@/server/grove/identity";
import { orgOf, setOrg } from "@/server/grove/orgs";

const U = schema.users;

export const GET = handler(async (_req, me) => {
  const org = await orgOf(me);
  const [u] = await db().select({ email: U.email }).from(U).where(eq(U.id, me.id)).limit(1);
  return json({
    configured: true,
    id: me.id,
    displayName: me.displayName,
    email: u?.email ?? null,
    org: org && { code: org.code, name: org.name },
  });
});

export const PATCH = handler(async (req, me) => {
  const b = await body<{ name?: unknown; email?: unknown; orgCode?: unknown }>(req);
  if (b.name === undefined && b.email === undefined && !("orgCode" in b))
    throw new HttpError(400, "Send name, email, orgCode, or some of them.");
  const email = b.email === undefined ? undefined : cleanEmail(b.email);
  if (email === "") throw new HttpError(400, "That email address doesn't look right.");
  // The organisation first: an unknown code refuses the whole change.
  const org = "orgCode" in b ? await setOrg(me, b.orgCode) : undefined;
  if (email) await db().update(U).set({ email }).where(eq(U.id, me.id));
  const named = b.name !== undefined ? await rename(me, b) : { id: me.id, displayName: me.displayName };
  return json({ ...named, ...(email ? { email } : {}), ...(org !== undefined ? { org } : {}) });
});

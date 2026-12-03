/**
 * Organisations: an admin creates one with a name and gets a short code (and a join link).
 * Players enter the code on the name screen, or arrive with it in the link; the player and each
 * run they start record it, so results can be looked at per organisation.
 */
import "server-only";

import { randomInt } from "node:crypto";

import { and, asc, eq, sql } from "drizzle-orm";

import { db, schema } from "@/server/db";

import { HttpError } from "./errors";
import type { Player } from "./identity";

const O = schema.organizations;
const U = schema.users;
const R = schema.groveRuns;

/** A run under way belongs to the organisation the player is in now (the name screen comes after a run starts). */
const moveActiveRuns = async (me: Player, orgId: number | null) => {
  await db()
    .update(R)
    .set({ orgId })
    .where(and(eq(R.userId, me.id), eq(R.status, "active")));
  const M = schema.missionRuns;
  await db()
    .update(M)
    .set({ orgId })
    .where(and(eq(M.userId, me.id), eq(M.status, "active")));
};

/** How codes are written: upper case letters, digits and single dashes, 3 to 24 long. */
export function normCode(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const c = raw
    .trim()
    .toUpperCase()
    .replace(/[\s_]+/g, "-")
    .replace(/[^A-Z0-9-]/g, "")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
  return c.length >= 3 && c.length <= 24 ? c : null;
}

export async function orgByCode(code: unknown) {
  const c = normCode(code);
  if (!c) return null;
  const [o] = await db().select().from(O).where(eq(O.code, c)).limit(1);
  return o ?? null;
}

/** The player's organisation, or null. */
export async function orgOf(me: Player) {
  const [row] = await db()
    .select({ id: O.id, code: O.code, name: O.name })
    .from(U)
    .innerJoin(O, eq(O.id, U.orgId))
    .where(eq(U.id, me.id))
    .limit(1);
  return row ?? null;
}

/** Joins the organisation with this code; an empty code leaves it. Unknown codes are refused. */
export async function setOrg(me: Player, code: unknown) {
  if (code === null || code === "" || code === undefined) {
    await db().update(U).set({ orgId: null }).where(eq(U.id, me.id));
    await moveActiveRuns(me, null);
    return null;
  }
  const o = await orgByCode(code);
  if (!o) throw new HttpError(404, "We don't know that organisation code. Check it with your facilitator.");
  await db().update(U).set({ orgId: o.id }).where(eq(U.id, me.id));
  await moveActiveRuns(me, o.id);
  return { code: o.code, name: o.name };
}

/**
 * Every organisation with its numbers for one game: players who played it, runs and finished
 * runs. Organisations are shared by all games; the numbers are not.
 */
export async function listOrgsFor(game: string) {
  if (game === "grove") {
    return db()
      .select({
        id: O.id,
        code: O.code,
        name: O.name,
        createdAt: O.createdAt,
        players: sql<number>`(select count(distinct r.user_id)::int from grove_runs r where r.org_id = organizations.id)`,
        runs: sql<number>`(select count(*)::int from grove_runs r where r.org_id = organizations.id)`,
        finished: sql<number>`(select count(*)::int from grove_runs r where r.org_id = organizations.id and r.status = 'complete')`,
      })
      .from(O)
      .orderBy(asc(O.name));
  }
  return db()
    .select({
      id: O.id,
      code: O.code,
      name: O.name,
      createdAt: O.createdAt,
      players: sql<number>`(select count(distinct r.user_id)::int from mission_runs r where r.org_id = organizations.id and r.game_id = ${game})`,
      runs: sql<number>`(select count(*)::int from mission_runs r where r.org_id = organizations.id and r.game_id = ${game})`,
      finished: sql<number>`(select count(*)::int from mission_runs r where r.org_id = organizations.id and r.game_id = ${game} and r.status = 'complete')`,
    })
    .from(O)
    .orderBy(asc(O.name));
}

/** A code from a name: its first letters plus two digits, e.g. "Acme Corp" → "ACMECO-42". */
const codeFrom = (name: string) =>
  `${(normCode(name) ?? "ORG").replace(/-/g, "").slice(0, 6) || "ORG"}-${randomInt(10, 100)}`;

export async function createOrg(input: unknown) {
  const b = (input ?? {}) as { name?: unknown; code?: unknown };
  const name = typeof b.name === "string" ? b.name.replace(/\s+/g, " ").trim().slice(0, 80) : "";
  if (!name) throw new HttpError(400, "Send the organisation's name.");
  const wanted = b.code === undefined || b.code === "" ? null : normCode(b.code);
  if (b.code && !wanted)
    throw new HttpError(400, "Codes are 3 to 24 letters, digits or dashes.");
  for (let i = 0; i < 8; i++) {
    const code = wanted ?? codeFrom(name);
    const [o] = await db().insert(O).values({ code, name }).onConflictDoNothing().returning();
    if (o) return o;
    if (wanted) throw new HttpError(409, `The code ${wanted} is already used.`);
  }
  throw new HttpError(500, "Couldn't find a free code. Give one yourself.");
}

export async function updateOrg(id: number, input: unknown) {
  const b = (input ?? {}) as { name?: unknown };
  const name = typeof b.name === "string" ? b.name.replace(/\s+/g, " ").trim().slice(0, 80) : "";
  if (!name) throw new HttpError(400, "Send the new name.");
  const [o] = await db().update(O).set({ name }).where(eq(O.id, id)).returning();
  if (!o) throw new HttpError(404, "No such organisation.");
  return o;
}

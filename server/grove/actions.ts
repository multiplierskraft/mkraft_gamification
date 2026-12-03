/**
 * Smaller run changes and the player's own settings: Relaxed mode, start over, hidden finds,
 * the Spore Sprint bonus, display name and preferences.
 */
import "server-only";

import { and, eq } from "drizzle-orm";

import { PERK_KIND, PERK_LIST } from "@/engine/grove/perks";
import { db, schema } from "@/server/db";

import { HttpError } from "./errors";
import { cleanName, type Player } from "./identity";
import { activeRunFor, resultsOf, toRun } from "./runs";

const R = schema.groveRuns;

/** Relaxed mode can only change before the first level is finished. */
export async function setRelaxed(me: Player, runId: string, input: unknown) {
  const relaxed = (input as { relaxed?: unknown })?.relaxed;
  if (typeof relaxed !== "boolean") throw new HttpError(400, "Send { relaxed: true | false }.");
  return db().transaction(async (tx) => {
    const row = await activeRunFor(tx, me.id, runId, true);
    const results = await resultsOf(tx, row.id);
    if (results.length) throw new HttpError(409, "Relaxed mode is set before the first level.");
    const [next] = await tx.update(R).set({ relaxed }).where(eq(R.id, row.id)).returning();
    return toRun(next, results);
  });
}

/** Start over: the run is kept as history, marked abandoned. */
export async function abandonRun(me: Player, runId: string) {
  return db().transaction(async (tx) => {
    const row = await activeRunFor(tx, me.id, runId, true);
    await tx.update(R).set({ status: "abandoned", endedAt: new Date() }).where(eq(R.id, row.id));
    const A = schema.groveLevelAttempts;
    await tx
      .update(A)
      .set({ status: "abandoned", endedAt: new Date() })
      .where(and(eq(A.runId, row.id), eq(A.status, "in_progress")));
    return { ok: true };
  });
}

/** A hidden find: once per run, only while a level is being played. */
export async function collectPerk(me: Player, runId: string, perkId: string) {
  const perk = PERK_LIST.find((p) => p.id === perkId);
  if (!perk) throw new HttpError(404, "No such find.");
  return db().transaction(async (tx) => {
    const row = await activeRunFor(tx, me.id, runId, true);
    if (row.perks.includes(perk.id)) return toRun(row, await resultsOf(tx, row.id));
    const A = schema.groveLevelAttempts;
    const [playing] = await tx
      .select({ id: A.id })
      .from(A)
      .where(and(eq(A.runId, row.id), eq(A.status, "in_progress")))
      .limit(1);
    if (!playing) throw new HttpError(409, "Finds are collected during a level.");
    const [next] = await tx
      .update(R)
      .set({
        perks: [...row.perks, perk.id],
        energy: Math.min(100, row.energy + PERK_KIND[perk.kind].energy),
      })
      .where(eq(R.id, row.id))
      .returning();
    return toRun(next, await resultsOf(tx, row.id));
  });
}

/**
 * +5 Growth after a Spore Sprint break, once per run. The Sprint game hasn't moved to this app
 * yet, so the server can only check "once per run, after Level 1"; when it moves, check its
 * sprint_runs rows here too.
 */
export async function claimSprintBonus(me: Player, runId: string) {
  return db().transaction(async (tx) => {
    const row = await activeRunFor(tx, me.id, runId, true);
    if (row.growthBonus) throw new HttpError(409, "The Sprint bonus was already claimed.");
    if (row.level < 2) throw new HttpError(409, "The Sprint opens after Level 1.");
    const [next] = await tx.update(R).set({ growthBonus: 5 }).where(eq(R.id, row.id)).returning();
    return toRun(next, await resultsOf(tx, row.id));
  });
}

export async function rename(me: Player, input: unknown) {
  const name = cleanName((input as { name?: unknown })?.name);
  if (!name) throw new HttpError(400, "Send { name } with at least one letter.");
  const u = schema.users;
  await db().update(u).set({ displayName: name }).where(eq(u.id, me.id));
  // The board shows the new name at once.
  const L = schema.leaderboardEntries;
  await db().update(L).set({ displayName: name }).where(eq(L.userId, me.id));
  await db().update(schema.missionStandings).set({ displayName: name }).where(eq(schema.missionStandings.userId, me.id));
  return { id: me.id, displayName: name };
}

const P = schema.userPreferences;
const prefsOf = (p: typeof P.$inferSelect | undefined) => ({
  muted: p?.muted ?? false,
  music: p?.music ?? 0.6,
  ambience: p?.ambience ?? true,
  effects: p?.effects ?? true,
  graphicsQuality: p?.graphicsQuality ?? null,
});

export async function getPreferences(me: Player) {
  const [p] = await db().select().from(P).where(eq(P.userId, me.id)).limit(1);
  return prefsOf(p);
}

export async function putPreferences(me: Player, input: unknown) {
  const b = (input ?? {}) as Record<string, unknown>;
  const set: Partial<typeof P.$inferInsert> = {};
  if (typeof b.muted === "boolean") set.muted = b.muted;
  if (typeof b.music === "number" && b.music >= 0 && b.music <= 1) set.music = b.music;
  if (typeof b.ambience === "boolean") set.ambience = b.ambience;
  if (typeof b.effects === "boolean") set.effects = b.effects;
  if (b.graphicsQuality === "high" || b.graphicsQuality === "low") set.graphicsQuality = b.graphicsQuality;
  const [p] = await db()
    .insert(P)
    .values({ userId: me.id, ...set })
    .onConflictDoUpdate({ target: P.userId, set: { ...set, updatedAt: new Date() } })
    .returning();
  return prefsOf(p);
}

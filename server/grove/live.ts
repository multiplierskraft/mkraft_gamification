/**
 * Live controls for a facilitator running a session: pause play for everyone, one organisation
 * or one player, and give a player extra time on the level they're playing.
 *
 * Players' browsers ask `controlFor` every few seconds while a level is on. A pause stops the
 * level clock (the browser records `$pause` / `$resume`); extra time is added to the attempt
 * and the browser applies it as an `extend` action. When the level is completed the server
 * allows the replay only as much paused time as these pauses covered, and only the extra time
 * given (see `limitsFor`).
 */
import "server-only";

import { and, desc, eq, gt, isNull, or, sql } from "drizzle-orm";

import { db, schema } from "@/server/db";

import { HttpError } from "./errors";
import type { Player } from "./identity";
import type { Q } from "./runs";

const PW = schema.pauseWindows;
const A = schema.groveLevelAttempts;
const R = schema.groveRuns;
const U = schema.users;
const O = schema.organizations;
const E = schema.groveAttemptEvents;

/** Most extra time one attempt can be given. */
const MAX_EXTRA_MS = 30 * 60 * 1000;
/** Slack per pause for the browser noticing it late (it asks every few seconds). */
const PAUSE_SLACK_MS = 15_000;

type Scope = "all" | "org" | "user";

/** The games a facilitator can pause; each is paused on its own. */
const GAMES = ["grove", "summit", "orbit"] as const;
export type LiveGame = (typeof GAMES)[number];
export const liveGame = (g: unknown): LiveGame => (GAMES.find((x) => x === g) ?? "grove");

/** Pauses of this game that apply to this player: everyone's, their org's, theirs. */
const appliesTo = (userId: string, orgId: number | null, game: LiveGame = "grove") =>
  and(
    eq(PW.gameId, game),
    or(
      eq(PW.scope, "all"),
      orgId !== null ? and(eq(PW.scope, "org"), eq(PW.orgId, orgId)) : undefined,
      and(eq(PW.scope, "user"), eq(PW.userId, userId)),
    ),
  );

const byOf = (scopes: string[]) =>
  scopes.includes("all") ? "all" : scopes.includes("org") ? "org" : scopes.length ? "you" : null;

/** For a mission game's browser: is play paused for this player, and was their run ended? */
export async function missionControlFor(me: Player, game: "summit" | "orbit") {
  const [u] = await db().select({ orgId: U.orgId }).from(U).where(eq(U.id, me.id)).limit(1);
  const open = await db()
    .select({ scope: PW.scope })
    .from(PW)
    .where(and(isNull(PW.endedAt), appliesTo(me.id, u?.orgId ?? null, game)));
  const scopes = open.map((p) => p.scope);
  return { paused: scopes.length > 0, by: byOf(scopes) };
}

/** For the player's browser: is play paused for them, and how much extra time this attempt has. */
export async function controlFor(me: Player, attemptId: string | null) {
  const [u] = await db().select({ orgId: U.orgId }).from(U).where(eq(U.id, me.id)).limit(1);
  const open = await db()
    .select({ scope: PW.scope })
    .from(PW)
    .where(and(isNull(PW.endedAt), appliesTo(me.id, u?.orgId ?? null)));
  let extraMs = 0;
  // A facilitator reset the level being played, or the whole game, from the admin screen.
  let ended: "level" | "run" | null = null;
  if (attemptId && /^[0-9a-f-]{36}$/i.test(attemptId)) {
    const [a] = await db()
      .select({ extraMs: A.extraMs, status: A.status, runStatus: R.status })
      .from(A)
      .innerJoin(R, eq(R.id, A.runId))
      .where(and(eq(A.id, attemptId), eq(R.userId, me.id)))
      .limit(1);
    extraMs = a?.extraMs ?? 0;
    if (a?.runStatus === "abandoned") ended = "run";
    else if (a?.status === "abandoned") ended = "level";
  }
  const scopes = open.map((p) => p.scope);
  return {
    paused: scopes.length > 0,
    by: byOf(scopes),
    extraMs,
    ended,
  };
}

/**
 * For the replay of a finished attempt: how much paused time and extra time it may use. Paused
 * time is what the pauses that applied to this player covered while the attempt was on.
 */
export async function limitsFor(
  q: Q,
  a: { startedAt: Date; extraMs: number },
  userId: string,
  orgId: number | null,
) {
  const from = a.startedAt;
  const to = new Date();
  const windows = await q
    .select({ startedAt: PW.startedAt, endedAt: PW.endedAt })
    .from(PW)
    .where(
      and(
        appliesTo(userId, orgId),
        sql`${PW.startedAt} < ${to.toISOString()}`,
        or(isNull(PW.endedAt), gt(PW.endedAt, from)),
      ),
    );
  let maxPauseMs = 0;
  for (const w of windows) {
    const s = Math.max(w.startedAt.getTime(), from.getTime());
    const e = Math.min((w.endedAt ?? to).getTime(), to.getTime());
    if (e > s) maxPauseMs += e - s + PAUSE_SLACK_MS;
  }
  return { maxPauseMs, maxExtendMs: a.extraMs };
}

// ── Admin ────────────────────────────────────────────────────────────────────

function target(input: unknown): { scope: Scope; orgId: number | null; userId: string | null; gameId: LiveGame } {
  const b = (input ?? {}) as { scope?: unknown; orgId?: unknown; userId?: unknown; game?: unknown };
  const gameId = liveGame(b.game);
  if (b.scope === "all") return { scope: "all", orgId: null, userId: null, gameId };
  if (b.scope === "org" && Number.isInteger(b.orgId)) return { scope: "org", orgId: b.orgId as number, userId: null, gameId };
  if (b.scope === "user" && typeof b.userId === "string" && /^[0-9a-f-]{36}$/i.test(b.userId))
    return { scope: "user", orgId: null, userId: b.userId, gameId };
  throw new HttpError(400, "Send { scope: 'all' }, { scope: 'org', orgId } or { scope: 'user', userId }.");
}

const sameTarget = (t: ReturnType<typeof target>) =>
  and(
    eq(PW.gameId, t.gameId),
    eq(PW.scope, t.scope),
    t.orgId !== null ? eq(PW.orgId, t.orgId) : isNull(PW.orgId),
    t.userId !== null ? eq(PW.userId, t.userId) : isNull(PW.userId),
    isNull(PW.endedAt),
  );

export async function pause(input: unknown) {
  const t = target(input);
  const [open] = await db().select({ id: PW.id }).from(PW).where(sameTarget(t)).limit(1);
  if (open) return { paused: true, already: true };
  await db().insert(PW).values(t);
  return { paused: true };
}

export async function resume(input: unknown) {
  const t = target(input);
  const ended = await db().update(PW).set({ endedAt: new Date() }).where(sameTarget(t)).returning({ id: PW.id });
  return { resumed: ended.length > 0 };
}

export async function giveExtraTime(input: unknown) {
  const b = (input ?? {}) as { attemptId?: unknown; seconds?: unknown };
  const seconds = typeof b.seconds === "number" ? Math.round(b.seconds) : NaN;
  if (typeof b.attemptId !== "string" || !/^[0-9a-f-]{36}$/i.test(b.attemptId))
    throw new HttpError(400, "Send the attemptId.");
  if (!(seconds >= 10 && seconds <= 600)) throw new HttpError(400, "Give between 10 and 600 seconds at a time.");
  const [a] = await db()
    .update(A)
    .set({ extraMs: sql`least(${A.extraMs} + ${seconds * 1000}, ${MAX_EXTRA_MS})` })
    .where(and(eq(A.id, b.attemptId), eq(A.status, "in_progress")))
    .returning({ extraMs: A.extraMs });
  if (!a) throw new HttpError(404, "That level isn't being played any more.");
  return { extraMs: a.extraMs };
}

/** What the Live tab shows for one game: open pauses, and everyone playing it right now. */
export async function liveState(game: LiveGame = "grove") {
  const pauses = await db()
    .select({ id: PW.id, scope: PW.scope, orgId: PW.orgId, userId: PW.userId, startedAt: PW.startedAt, org: O.name, player: U.displayName })
    .from(PW)
    .leftJoin(O, eq(O.id, PW.orgId))
    .leftJoin(U, eq(U.id, PW.userId))
    .where(and(isNull(PW.endedAt), eq(PW.gameId, game)))
    .orderBy(desc(PW.startedAt));
  const since = new Date(Date.now() - 3 * 60 * 60 * 1000);
  const paused = (p: { userId: string; orgId: number | null }) =>
    pauses.some((w) => w.scope === "all" || (w.scope === "org" && w.orgId === p.orgId) || (w.scope === "user" && w.userId === p.userId));
  const pausedSelf = (userId: string) => pauses.some((w) => w.scope === "user" && w.userId === userId);
  if (game !== "grove") {
    // Mission games: every run in progress that moved in the last 3 hours.
    const M = schema.missionRuns;
    const runs = await db()
      .select({
        runId: M.id,
        chapter: M.chapter,
        phase: M.phase,
        startedAt: M.startedAt,
        lastEventAt: M.updatedAt,
        userId: U.id,
        player: U.displayName,
        orgId: U.orgId,
        org: O.name,
      })
      .from(M)
      .innerJoin(U, eq(U.id, M.userId))
      .leftJoin(O, eq(O.id, U.orgId))
      .where(and(eq(M.gameId, game), eq(M.status, "active"), gt(M.updatedAt, since)))
      .orderBy(desc(M.updatedAt));
    return {
      pauses,
      playing: runs.map((r) => ({ ...r, attemptId: r.runId, level: r.chapter + 1, extraMs: 0, paused: paused(r), pausedSelf: pausedSelf(r.userId) })),
    };
  }
  const playing = await db()
    .select({
      attemptId: A.id,
      level: A.level,
      startedAt: A.startedAt,
      extraMs: A.extraMs,
      userId: U.id,
      player: U.displayName,
      orgId: U.orgId,
      org: O.name,
      lastEventAt: sql<string | null>`(select max(${E.serverTs}) from ${E} where ${E.attemptId} = ${A.id})`,
    })
    .from(A)
    .innerJoin(R, eq(R.id, A.runId))
    .innerJoin(U, eq(U.id, R.userId))
    .leftJoin(O, eq(O.id, U.orgId))
    .where(and(eq(A.status, "in_progress"), gt(A.startedAt, since)))
    .orderBy(desc(A.startedAt));
  return {
    pauses,
    playing: playing.map((p) => ({ ...p, paused: paused(p), pausedSelf: pausedSelf(p.userId) })),
  };
}


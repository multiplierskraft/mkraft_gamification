/**
 * The admin screen's queries for mission games (The Summit Window, Orbital Horizon): overview
 * numbers and AI spend, runs, one run in full, the leaderboard and a CSV of runs. Access is
 * checked by `adminHandler` (server/grove/admin.ts), the same token as the Grove's admin.
 */
import "server-only";

import { and, asc, count, desc, eq, gte, ilike, isNull, or, sql } from "drizzle-orm";

import type { MissionGame } from "@/engine/summit/sync";
import { db, schema } from "@/server/db";
import { HttpError } from "@/server/grove/errors";

const U = schema.users;
const O = schema.organizations;
const R = schema.missionRuns;
const T = schema.missionTalkTurns;
const S = schema.missionStandings;
const AI = schema.aiCalls;
const ACT = schema.missionActions;

const n = (v: unknown) => Number(v ?? 0);
const DAY = 24 * 60 * 60 * 1000;
const STATUSES = ["active", "complete", "abandoned"] as const;

const orgFilter = (org: number | null | undefined) =>
  org === null || org === undefined ? undefined : org === 0 ? isNull(R.orgId) : eq(R.orgId, org);

async function aiTotals(game: MissionGame, since?: Date) {
  const [t] = await db()
    .select({
      calls: count(),
      failed: sql<number>`count(*) filter (where not ${AI.ok})::int`,
      input: sql<number>`coalesce(sum(${AI.inputTokens}), 0)::int`,
      cached: sql<number>`coalesce(sum(${AI.cachedTokens}), 0)::int`,
      output: sql<number>`coalesce(sum(${AI.outputTokens}), 0)::int`,
      avgMs: sql<number>`coalesce(avg(${AI.ms}) filter (where ${AI.ok}), 0)::int`,
    })
    .from(AI)
    .where(and(eq(AI.gameId, game), since ? gte(AI.createdAt, since) : undefined));
  return { calls: n(t.calls), failed: n(t.failed), input: n(t.input), cached: n(t.cached), output: n(t.output), avgMs: n(t.avgMs) };
}

export async function missionStats(game: MissionGame) {
  const q = db();
  const byStatus = await q.select({ status: R.status, runs: count() }).from(R).where(eq(R.gameId, game)).groupBy(R.status);
  const outcomes = await q
    .select({ outcome: R.outcome, runs: count() })
    .from(R)
    .where(and(eq(R.gameId, game), eq(R.status, "complete")))
    .groupBy(R.outcome);
  const leaders = await q
    .select({ leader: R.leader, runs: count() })
    .from(R)
    .where(and(eq(R.gameId, game), sql`${R.leader} is not null`))
    .groupBy(R.leader);
  const phases = await q
    .select({ phase: R.phase, chapter: R.chapter, runs: count() })
    .from(R)
    .where(and(eq(R.gameId, game), eq(R.status, "active")))
    .groupBy(R.phase, R.chapter);
  const [people] = await q
    .select({
      players: sql<number>`count(distinct ${R.userId})::int`,
      recent: sql<number>`count(distinct ${R.userId}) filter (where ${R.updatedAt} >= ${new Date(Date.now() - 7 * DAY).toISOString()}::timestamptz)::int`,
      talkTurns: sql<number>`coalesce(sum(${R.talkTurns}), 0)::int`,
      avgMinutes: sql<number>`(coalesce(avg(${R.activeMs}) filter (where ${R.status} = 'complete'), 0) / 60000)::int`,
    })
    .from(R)
    .where(eq(R.gameId, game));
  const recent = await q
    .select({ id: R.id, player: U.displayName, status: R.status, phase: R.phase, chapter: R.chapter, updatedAt: R.updatedAt })
    .from(R)
    .innerJoin(U, eq(U.id, R.userId))
    .where(eq(R.gameId, game))
    .orderBy(desc(R.updatedAt))
    .limit(8);
  return {
    runs: Object.fromEntries(byStatus.map((r) => [r.status, n(r.runs)])) as Record<string, number>,
    outcomes: outcomes.map((o) => ({ outcome: o.outcome ?? "—", runs: n(o.runs) })),
    leaders: leaders.map((l) => ({ leader: l.leader!, runs: n(l.runs) })),
    phases: phases.map((p) => ({ phase: p.phase, chapter: p.chapter, runs: n(p.runs) })),
    players: n(people.players),
    activeLast7Days: n(people.recent),
    talkTurns: n(people.talkTurns),
    avgMinutes: n(people.avgMinutes),
    ai: { all: await aiTotals(game), last7Days: await aiTotals(game, new Date(Date.now() - 7 * DAY)) },
    recent,
  };
}

export async function missionRuns(
  game: MissionGame,
  opts: { status?: string | null; search?: string | null; org?: number | null; limit: number; offset: number },
) {
  const status = STATUSES.find((s) => s === opts.status);
  const where = and(
    eq(R.gameId, game),
    status ? eq(R.status, status) : undefined,
    opts.search
      ? or(ilike(U.displayName, `%${opts.search.replace(/[%_]/g, "")}%`), sql`${R.id}::text = ${opts.search}`)
      : undefined,
    orgFilter(opts.org),
  );
  const rows = await db()
    .select({
      id: R.id,
      player: U.displayName,
      org: O.name,
      status: R.status,
      mode: R.mode,
      phase: R.phase,
      chapter: R.chapter,
      leader: R.leader,
      outcome: R.outcome,
      actions: R.actionCount,
      talkTurns: R.talkTurns,
      activeMs: R.activeMs,
      startedAt: R.startedAt,
      updatedAt: R.updatedAt,
      finishedAt: R.finishedAt,
    })
    .from(R)
    .innerJoin(U, eq(U.id, R.userId))
    .leftJoin(O, eq(O.id, R.orgId))
    .where(where)
    .orderBy(desc(R.startedAt))
    .limit(opts.limit)
    .offset(opts.offset);
  const [{ total }] = await db().select({ total: count() }).from(R).innerJoin(U, eq(U.id, R.userId)).where(where);
  return { total: n(total), rows };
}

/** One run in full: its state (the engine's record), the 1:1 talks, AI use and action mix. */
export async function missionRunDetail(runId: string) {
  const [row] = await db()
    .select({ run: R, player: U.displayName, org: O.name })
    .from(R)
    .innerJoin(U, eq(U.id, R.userId))
    .leftJoin(O, eq(O.id, R.orgId))
    .where(eq(R.id, runId))
    .limit(1);
  if (!row) throw new HttpError(404, "No such run.");
  const talks = await db()
    .select({ id: T.id, charId: T.charId, meeting: T.meeting, turn: T.turn, message: T.message, reply: T.reply, source: T.source, used: T.used, at: T.createdAt })
    .from(T)
    .where(eq(T.runId, runId))
    .orderBy(asc(T.createdAt));
  const [ai] = await db()
    .select({
      calls: count(),
      input: sql<number>`coalesce(sum(${AI.inputTokens}), 0)::int`,
      cached: sql<number>`coalesce(sum(${AI.cachedTokens}), 0)::int`,
      output: sql<number>`coalesce(sum(${AI.outputTokens}), 0)::int`,
    })
    .from(AI)
    .where(eq(AI.runId, runId));
  const actions = await db()
    .select({ type: ACT.type, n: count() })
    .from(ACT)
    .where(eq(ACT.runId, runId))
    .groupBy(ACT.type);
  const { state, ...run } = row.run;
  return {
    run,
    player: row.player,
    org: row.org,
    state,
    talks: talks.map((t) => {
      const r = t.reply as { characterReply?: string; aiCoachTip?: string; psychologicalTags?: { label: string; category: string }[] };
      return { ...t, reply: { text: r.characterReply ?? "", tip: r.aiCoachTip ?? "", tags: r.psychologicalTags ?? [] } };
    }),
    ai: { calls: n(ai.calls), input: n(ai.input), cached: n(ai.cached), output: n(ai.output) },
    actions: Object.fromEntries(actions.map((a) => [a.type, n(a.n)])),
  };
}

export async function missionAbandon(runId: string) {
  const done = await db()
    .update(R)
    .set({ status: "abandoned", updatedAt: new Date(), openMeeting: null })
    .where(and(eq(R.id, runId), eq(R.status, "active")))
    .returning({ id: R.id });
  if (!done.length) throw new HttpError(409, "That run isn't active.");
  return { ok: true };
}

export async function missionBoard(game: MissionGame, limit: number) {
  return db()
    .select({
      userId: S.userId,
      runId: S.runId,
      name: S.displayName,
      outcome: S.outcome,
      objectives: S.objectives,
      vitals: S.vitals,
      rankKey: S.rankKey,
      updatedAt: S.updatedAt,
    })
    .from(S)
    .where(eq(S.gameId, game))
    .orderBy(desc(S.rankKey), S.updatedAt)
    .limit(limit);
}

export async function missionBoardRemove(game: MissionGame, userId: string) {
  await db().delete(S).where(and(eq(S.gameId, game), eq(S.userId, userId)));
  return { ok: true };
}

const csvCell = (v: unknown) => {
  const s = v === null || v === undefined ? "" : v instanceof Date ? v.toISOString() : String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

/** Every run of the game as CSV, one line per run, with the final vitals. */
export async function missionRunsCsv(game: MissionGame) {
  const rows = await db()
    .select({
      runId: R.id,
      player: U.displayName,
      orgCode: O.code,
      status: R.status,
      mode: R.mode,
      leader: R.leader,
      phase: R.phase,
      day: sql<number>`${R.chapter} + 1`,
      outcome: R.outcome,
      actions: R.actionCount,
      talkTurns: R.talkTurns,
      activeMinutes: sql<number>`round(${R.activeMs} / 60000.0, 1)`,
      trust: sql<number>`(${R.state}->'metrics'->>'trust')::int`,
      momentum: sql<number>`(${R.state}->'metrics'->>'momentum')::int`,
      delivery: sql<number>`(${R.state}->'metrics'->>'delivery')::int`,
      self: sql<number>`(${R.state}->'metrics'->>'self')::int`,
      objectives: sql<number>`jsonb_array_length(coalesce(${R.state}->'objectivesMet', '[]'::jsonb))`,
      startedAt: R.startedAt,
      finishedAt: R.finishedAt,
    })
    .from(R)
    .innerJoin(U, eq(U.id, R.userId))
    .leftJoin(O, eq(O.id, R.orgId))
    .where(eq(R.gameId, game))
    .orderBy(desc(R.startedAt));
  const head = rows.length ? Object.keys(rows[0]) : ["runId"];
  return [head.join(","), ...rows.map((r) => head.map((k) => csvCell(r[k as keyof typeof r])).join(","))].join("\n");
}

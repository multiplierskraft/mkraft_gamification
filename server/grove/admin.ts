/**
 * The admin screen's server side: who may use it (ADMIN_TOKEN), and the queries behind each
 * tab — overview numbers, players, runs, the leaderboard, answers, exports and content versions.
 */
import "server-only";

import { timingSafeEqual } from "node:crypto";

import { and, count, desc, eq, ilike, inArray, isNull, or, sql } from "drizzle-orm";
import { connection, type NextRequest } from "next/server";

import { defaultTexts } from "@/engine/grove/text";
import { changedTuning } from "@/engine/grove/tuning";
import { db, schema } from "@/server/db";

import { cleanName } from "./identity";
import { publishVersion, storedTuning, type ContentConfig } from "./content";
import { HttpError } from "./errors";
import { dbConfigured, json } from "./http";
import { latestAiReportFor, reportForRun } from "./report";
import { resultsOf, toRun } from "./runs";

const U = schema.users;
const R = schema.groveRuns;
const A = schema.groveLevelAttempts;
const LR = schema.groveLevelResults;
const D = schema.groveDecisions;
const L = schema.leaderboardEntries;
const CV = schema.contentVersions;
const O = schema.organizations;

// ── Access ───────────────────────────────────────────────────────────────────

/** null: admin is switched off (no token set). */
function allowed(req: NextRequest): boolean | null {
  const token = process.env.ADMIN_TOKEN;
  if (!token || token.length < 16) return null;
  const sent = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? "";
  const a = Buffer.from(sent);
  const b = Buffer.from(token);
  return a.length === b.length && timingSafeEqual(a, b);
}

type Ctx<P> = { params: Promise<P> };

/** Wraps an admin route: token checked, database required, errors as JSON. */
export function adminHandler<P = Record<string, never>>(
  fn: (req: NextRequest, params: P) => Promise<Response>,
) {
  return async (req: NextRequest, ctx: Ctx<P>) => {
    await connection();
    const ok = allowed(req);
    if (ok === null) return json({ error: "The admin screen is switched off (no ADMIN_TOKEN)." }, 404);
    if (!ok) return json({ error: "Wrong or missing admin token." }, 401);
    if (!dbConfigured()) return json({ configured: false }, 503);
    try {
      return await fn(req, await ctx.params);
    } catch (err) {
      if (err instanceof HttpError) return json({ error: err.message, ...err.extra }, err.status);
      console.error(err);
      return json({ error: "Something went wrong on the server." }, 500);
    }
  };
}

const n = (v: unknown) => Number(v ?? 0);
const DAY = 24 * 60 * 60 * 1000;

// ── Overview ─────────────────────────────────────────────────────────────────

export async function stats() {
  const q = db();
  const since = new Date(Date.now() - 7 * DAY);
  const [[players], [active7], runs, endings, levels, attempts, quality, recent] = await Promise.all([
    // The Grove's players: people with a Grove run (the other games count their own).
    q.select({ n: sql<number>`count(distinct ${R.userId})::int` }).from(R),
    q
      .select({ n: sql<number>`count(distinct ${R.userId})::int` })
      .from(A)
      .innerJoin(R, eq(R.id, A.runId))
      .where(sql`${A.startedAt} >= ${since.toISOString()}`),
    q.select({ status: R.status, n: count() }).from(R).groupBy(R.status),
    q
      .select({ ending: R.ending, n: count(), health: sql<number>`round(avg(${R.health}))::int` })
      .from(R)
      .where(sql`${R.ending} is not null`)
      .groupBy(R.ending),
    q
      .select({
        level: LR.level,
        played: count(),
        won: sql<number>`count(*) filter (where ${LR.won})::int`,
        points: sql<number>`round(avg(${LR.points}))::int`,
        skill: sql<number>`round(avg((select avg(v::numeric) from jsonb_each_text(${LR.skills}) as s(k, v))))::int`,
        heartLost: sql<number>`round(avg(${LR.heartLost}), 1)::float`,
      })
      .from(LR)
      .groupBy(LR.level)
      .orderBy(LR.level),
    q
      .select({ level: A.level, status: A.status, n: count() })
      .from(A)
      .groupBy(A.level, A.status),
    q.select({ quality: D.quality, n: count() }).from(D).groupBy(D.quality),
    q
      .select({
        at: LR.createdAt,
        level: LR.level,
        won: LR.won,
        points: LR.points,
        runId: LR.runId,
        player: U.displayName,
      })
      .from(LR)
      .innerJoin(R, eq(R.id, LR.runId))
      .innerJoin(U, eq(U.id, R.userId))
      .orderBy(desc(LR.createdAt))
      .limit(12),
  ]);
  return {
    players: n(players.n),
    activeLast7Days: n(active7.n),
    runs: Object.fromEntries(runs.map((r) => [r.status, n(r.n)])),
    endings: endings.map((e) => ({ ending: e.ending, runs: n(e.n), avgHealth: e.health })),
    levels: [1, 2, 3, 4, 5].map((lv) => {
      const r = levels.find((x) => x.level === lv);
      const at = attempts.filter((x) => x.level === lv);
      const started = at.reduce((s, x) => s + n(x.n), 0);
      const abandoned = n(at.find((x) => x.status === "abandoned")?.n);
      return {
        level: lv,
        played: n(r?.played),
        won: n(r?.won),
        avgPoints: r?.points ?? null,
        avgSkill: r?.skill ?? null,
        avgHeartLost: r?.heartLost ?? null,
        attempts: started,
        abandoned,
      };
    }),
    answers: Object.fromEntries(quality.map((x) => [x.quality, n(x.n)])),
    recent,
  };
}

// ── Players ──────────────────────────────────────────────────────────────────

/** `org`: an organisation id, or 0 for players with none; null for everyone. */
const orgFilter = (col: typeof U.orgId | typeof R.orgId, org: number | null | undefined) =>
  org === null || org === undefined ? undefined : org === 0 ? isNull(col) : eq(col, org);

export async function players(search: string, limit: number, offset: number, org?: number | null) {
  const q = db();
  const like = `%${search.replace(/[%_]/g, "")}%`;
  const where = and(
    // The Grove's players only: the other games have their own Players tab.
    sql`exists (select 1 from ${R} where ${R.userId} = ${U.id})`,
    search ? or(ilike(U.displayName, like), ilike(U.email, like)) : undefined,
    orgFilter(U.orgId, org),
  );
  const rows = await q
    .select({
      id: U.id,
      name: U.displayName,
      email: U.email,
      org: O.name,
      orgCode: O.code,
      createdAt: U.createdAt,
      runs: sql<number>`(select count(*)::int from ${R} where ${R.userId} = ${U.id})`,
      lastRun: sql<Date | null>`(select max(${R.startedAt}) from ${R} where ${R.userId} = ${U.id})`,
      levelsDone: sql<number>`(select count(*)::int from ${LR} join ${R} r2 on r2.id = ${LR.runId} where r2.user_id = ${U.id})`,
      boardHealth: L.health,
      boardScore: L.score,
      onBoard: sql<boolean>`${L.userId} is not null`,
    })
    .from(U)
    .leftJoin(L, eq(L.userId, U.id))
    .leftJoin(O, eq(O.id, U.orgId))
    .where(where)
    .orderBy(desc(U.createdAt))
    .limit(limit)
    .offset(offset);
  const [{ total }] = await q.select({ total: count() }).from(U).where(where);
  return { total: n(total), rows };
}

export async function renamePlayer(userId: string, input: unknown) {
  const name = cleanName((input as { displayName?: unknown })?.displayName);
  if (!name) throw new HttpError(400, "Send { displayName } with at least one letter.");
  const [u] = await db().update(U).set({ displayName: name }).where(eq(U.id, userId)).returning();
  if (!u) throw new HttpError(404, "No such player.");
  await db().update(L).set({ displayName: name }).where(eq(L.userId, userId));
  return { id: u.id, displayName: u.displayName };
}

// ── Leaderboard ──────────────────────────────────────────────────────────────

export async function board(limit: number) {
  return db()
    .select({
      userId: L.userId,
      runId: L.runId,
      name: L.displayName,
      score: L.score,
      health: L.health,
      levels: L.levels,
      ending: L.ending,
      updatedAt: L.updatedAt,
    })
    .from(L)
    .orderBy(desc(L.rankKey), L.updatedAt)
    .limit(limit);
}

export async function removeFromBoard(userId: string) {
  const gone = await db().delete(L).where(eq(L.userId, userId)).returning({ userId: L.userId });
  if (!gone.length) throw new HttpError(404, "Not on the board.");
  return { removed: userId };
}

// ── Runs ─────────────────────────────────────────────────────────────────────

const STATUSES = ["active", "complete", "abandoned"] as const;

export async function runs(opts: {
  status?: string | null;
  search?: string | null;
  org?: number | null;
  limit: number;
  offset: number;
}) {
  const q = db();
  const status = STATUSES.find((s) => s === opts.status);
  const where = and(
    status ? eq(R.status, status) : undefined,
    opts.search
      ? or(ilike(U.displayName, `%${opts.search.replace(/[%_]/g, "")}%`), sql`${R.id}::text = ${opts.search}`)
      : undefined,
    orgFilter(R.orgId, opts.org),
  );
  const rows = await q
    .select({
      id: R.id,
      player: U.displayName,
      userId: U.id,
      org: O.name,
      status: R.status,
      level: R.level,
      health: R.health,
      energy: R.energy,
      ending: R.ending,
      relaxed: R.relaxed,
      contentVersion: R.contentVersionId,
      startedAt: R.startedAt,
      endedAt: R.endedAt,
      decisions: sql<number>`(select count(*)::int from ${D} where ${D.runId} = ${R.id})`,
    })
    .from(R)
    .innerJoin(U, eq(U.id, R.userId))
    .leftJoin(O, eq(O.id, R.orgId))
    .where(where)
    .orderBy(desc(R.startedAt))
    .limit(opts.limit)
    .offset(opts.offset);
  const [{ total }] = await q.select({ total: count() }).from(R).innerJoin(U, eq(U.id, R.userId)).where(where);
  return { total: n(total), rows };
}

export async function runDetail(runId: string) {
  const [row] = await db()
    .select({ run: R, player: U.displayName })
    .from(R)
    .innerJoin(U, eq(U.id, R.userId))
    .where(eq(R.id, runId))
    .limit(1);
  if (!row) throw new HttpError(404, "No such run.");
  const attempts = await db()
    .select({
      id: A.id,
      level: A.level,
      status: A.status,
      startedAt: A.startedAt,
      endedAt: A.endedAt,
      issues: sql<string[] | null>`${A.finalState}->'issues'`,
    })
    .from(A)
    .where(eq(A.runId, runId))
    .orderBy(A.startedAt);
  return {
    report: await reportForRun(row.run, row.player),
    // The run as the game sees it, for the PDF report.
    run: toRun(row.run, await resultsOf(db(), row.run.id)),
    attempts,
    aiReport: await latestAiReportFor(runId),
  };
}

export async function adminAbandonRun(runId: string) {
  const [r] = await db()
    .update(R)
    .set({ status: "abandoned", endedAt: new Date() })
    .where(and(eq(R.id, runId), eq(R.status, "active")))
    .returning({ id: R.id });
  if (!r) throw new HttpError(409, "Only an active run can be closed.");
  await db()
    .update(A)
    .set({ status: "abandoned", endedAt: new Date() })
    .where(and(eq(A.runId, runId), eq(A.status, "in_progress")));
  return { closed: runId };
}

/**
 * Starts the level the player is on again: its attempt in progress is closed, so everything done
 * in it (objectives, conversations, clock) is thrown away. The player's browser sees this on its
 * next check-in and opens the level afresh. Finished levels are kept.
 */
export async function adminResetLevel(runId: string) {
  const [run] = await db()
    .select({ id: R.id, level: R.level, status: R.status })
    .from(R)
    .where(eq(R.id, runId))
    .limit(1);
  if (!run) throw new HttpError(404, "No such run.");
  if (run.status !== "active") throw new HttpError(409, "This run is over: there's no level to reset.");
  const closed = await db()
    .update(A)
    .set({ status: "abandoned", endedAt: new Date() })
    .where(and(eq(A.runId, runId), eq(A.level, run.level), eq(A.status, "in_progress")))
    .returning({ id: A.id });
  if (!closed.length)
    throw new HttpError(
      409,
      `The player isn't playing Level ${run.level} right now. It will start fresh when they open it.`,
    );
  return { level: run.level, reset: closed.length };
}

// ── Answers ──────────────────────────────────────────────────────────────────

/** How often each answer was chosen, per question. */
export async function answers(level: number | null) {
  const rows = await db()
    .select({
      level: D.level,
      promptId: D.promptId,
      chosenId: D.chosenId,
      chosenText: sql<string>`min(${D.chosenText})`,
      quality: sql<string>`min(${D.quality}::text)`,
      style: sql<string | null>`min(${D.style}::text)`,
      n: count(),
      avgMs: sql<number | null>`round(avg(${D.msToAnswer}))::int`,
    })
    .from(D)
    .where(level ? eq(D.level, level) : undefined)
    .groupBy(D.level, D.promptId, D.chosenId)
    .orderBy(D.level, D.promptId, desc(count()));
  const prompts = new Map<string, { level: number; promptId: string; total: number; options: typeof rows }>();
  for (const r of rows) {
    const p = prompts.get(r.promptId) ?? { level: r.level, promptId: r.promptId, total: 0, options: [] };
    p.total += n(r.n);
    p.options.push(r);
    prompts.set(r.promptId, p);
  }
  return [...prompts.values()];
}

const csvCell = (v: unknown) => {
  const s = v === null || v === undefined ? "" : typeof v === "object" ? JSON.stringify(v) : String(v);
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

/** Every recorded answer as CSV, newest first (at most 50,000 rows). */
export async function decisionsCsv() {
  const rows = await db()
    .select({
      decidedAt: D.decidedAt,
      player: U.displayName,
      org: O.name,
      orgCode: O.code,
      runId: D.runId,
      level: D.level,
      seq: D.seq,
      promptId: D.promptId,
      prompt: D.promptText,
      chosenId: D.chosenId,
      chosen: D.chosenText,
      quality: D.quality,
      style: D.style,
      msToAnswer: D.msToAnswer,
      effects: D.effects,
      coaching: D.coaching,
    })
    .from(D)
    .innerJoin(R, eq(R.id, D.runId))
    .innerJoin(U, eq(U.id, R.userId))
    .leftJoin(O, eq(O.id, R.orgId))
    .orderBy(desc(D.decidedAt))
    .limit(50_000);
  const head = Object.keys(rows[0] ?? { decidedAt: 0 });
  const cols = rows.length
    ? head
    : ["decidedAt", "player", "org", "orgCode", "runId", "level", "seq", "promptId", "prompt", "chosenId", "chosen", "quality", "style", "msToAnswer", "effects", "coaching"];
  const lines = [cols.join(",")];
  for (const r of rows)
    lines.push(cols.map((c) => csvCell(c === "decidedAt" ? r.decidedAt.toISOString() : r[c as keyof typeof r])).join(","));
  return lines.join("\n");
}

// ── Content versions ─────────────────────────────────────────────────────────

export async function versions() {
  const defaults = defaultTexts();
  const rows = await db().select().from(CV).orderBy(desc(CV.id)).limit(100);
  const used = await db()
    .select({ v: R.contentVersionId, n: count() })
    .from(R)
    .where(inArray(R.contentVersionId, rows.length ? rows.map((r) => r.id) : [0]))
    .groupBy(R.contentVersionId);
  return rows.map((v) => {
    const texts = (v.config as Partial<ContentConfig>).texts ?? {};
    return {
      id: v.id,
      label: v.label,
      status: v.status,
      createdAt: v.createdAt,
      publishedAt: v.publishedAt,
      words: Object.keys(texts).length,
      edited: Object.keys(texts).filter((k) => k in defaults && texts[k] !== defaults[k]).length,
      numbersEdited: changedTuning(storedTuning((v.config as Partial<ContentConfig>).tuning)).length,
      runs: n(used.find((u) => u.v === v.id)?.n),
    };
  });
}

/** Publishes an older version's words and numbers again, as a new version. */
export async function restoreVersion(id: number) {
  const [v] = await db().select().from(CV).where(eq(CV.id, id)).limit(1);
  if (!v) throw new HttpError(404, "No such version.");
  const defaults = defaultTexts();
  const texts = Object.fromEntries(
    Object.entries({ ...defaults, ...((v.config as Partial<ContentConfig>).texts ?? {}) }).filter(
      ([k]) => k in defaults,
    ),
  );
  const tuning = storedTuning((v.config as Partial<ContentConfig>).tuning);
  const out = await publishVersion(
    db(),
    `Restored from version ${id}: ${v.label}`.slice(0, 120),
    texts,
    tuning,
  );
  return { published: out.id };
}

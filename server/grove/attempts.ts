/**
 * Level attempts: start one, take the player's events in batches, then complete it in one
 * transaction (spec §9 LC-10): replay the events, work out the outcome, update the run, store
 * the result, the reflection, every decision and the skill scores, and move the leaderboard.
 */
import "server-only";

import { and, asc, count, eq } from "drizzle-orm";

import { SPORE_LOG } from "@/engine/grove/content";
import { isLevel, replayLevel, type LevelEvent } from "@/engine/grove/replay";
import { applyOutcome } from "@/engine/grove/run";
import { withContent } from "@/engine/grove/text";
import { levelOf } from "@/lib/game/profile";
import { db, schema } from "@/server/db";

import { HttpError } from "./errors";
import type { Player } from "./identity";
import { recordStanding } from "./leaderboard";
import { activeRunFor, columnsOf, resultsOf, toRun, type Q } from "./runs";
import { limitsFor } from "./live";
import { contentDataFor } from "./texts";

const A = schema.groveLevelAttempts;
const E = schema.groveAttemptEvents;
const R = schema.groveRuns;

/** Most events one attempt may hold, and per request. */
const MAX_EVENTS = 3_000;
const MAX_BATCH = 300;
/** How far the browser's clock may run ahead of the server's before we flag it. */
const CLOCK_SLACK_MS = 15_000;

export async function startAttempt(me: Player, runId: string, level: number) {
  return db().transaction(async (tx) => {
    const run = await activeRunFor(tx, me.id, runId, true);
    if (!isLevel(level) || level !== run.level)
      throw new HttpError(409, `Level ${run.level} is the one to play next.`);
    // Only one attempt at a time: leaving a level without saying so abandons it.
    await tx
      .update(A)
      .set({ status: "abandoned", endedAt: new Date() })
      .where(and(eq(A.runId, run.id), eq(A.status, "in_progress")));
    const [a] = await tx.insert(A).values({ runId: run.id, level }).returning();
    return { attemptId: a.id, level, serverTime: a.startedAt.getTime() };
  });
}

/** The attempt, if it's this player's. */
async function attemptFor(q: Q, me: Player, attemptId: string, lock = false) {
  const base = q
    .select({ a: A, userId: R.userId })
    .from(A)
    .innerJoin(R, eq(R.id, A.runId))
    .where(eq(A.id, attemptId))
    .limit(1);
  const [row] = lock ? await base.for("update", { of: A }) : await base;
  if (!row || row.userId !== me.id) throw new HttpError(404, "No such attempt.");
  return row.a;
}

const TYPE = /^\$?[a-zA-Z]{2,20}$/;

/** Stores a batch of events. Re-sent events (same seq) are ignored, so retries are safe. */
export async function addEvents(me: Player, attemptId: string, input: unknown) {
  const list = (input as { events?: unknown })?.events;
  if (!Array.isArray(list) || list.length > MAX_BATCH)
    throw new HttpError(400, `Send { events: [...] }, at most ${MAX_BATCH} at a time.`);
  const events = list.map((raw, i) => {
    const e = raw as Partial<LevelEvent>;
    const payload = e.payload ?? {};
    if (
      !Number.isInteger(e.seq) ||
      (e.seq as number) < 1 ||
      typeof e.type !== "string" ||
      !TYPE.test(e.type) ||
      typeof payload !== "object" ||
      Array.isArray(payload) ||
      JSON.stringify(payload).length > 1_000 ||
      !Number.isFinite(e.clientTs)
    )
      throw new HttpError(400, `Event ${i + 1} isn't valid.`);
    return {
      attemptId,
      seq: e.seq as number,
      type: e.type,
      payload: payload as Record<string, unknown>,
      clientTs: Math.round(e.clientTs as number),
    };
  });
  const a = await attemptFor(db(), me, attemptId);
  if (a.status !== "in_progress") throw new HttpError(409, "This attempt is closed.");
  if (!events.length) return { stored: 0 };
  const [{ n }] = await db().select({ n: count() }).from(E).where(eq(E.attemptId, attemptId));
  if (n + events.length > MAX_EVENTS) throw new HttpError(413, "Too many events.");
  const stored = await db()
    .insert(E)
    .values(events)
    .onConflictDoNothing()
    .returning({ seq: E.seq });
  return { stored: stored.length };
}

export async function abandonAttempt(me: Player, attemptId: string) {
  const a = await attemptFor(db(), me, attemptId);
  if (a.status === "in_progress")
    await db().update(A).set({ status: "abandoned", endedAt: new Date() }).where(eq(A.id, a.id));
  return { ok: true };
}

const cleanReflection = (v: unknown) =>
  typeof v === "string" ? v.replace(/\u0000/g, "").trim().slice(0, 4_000) || null : null;

export async function completeAttempt(me: Player, attemptId: string, input: unknown) {
  const body = (input ?? {}) as { reflection?: unknown; endTs?: unknown; clientOutcome?: unknown };
  const reflection = cleanReflection(body.reflection);
  return db().transaction(async (tx) => {
    const a = await attemptFor(tx, me, attemptId, true);
    if (a.status !== "in_progress") throw new HttpError(409, "This attempt is closed.");
    const runRow = await activeRunFor(tx, me.id, a.runId, true);
    if (runRow.level !== a.level) throw new HttpError(409, "This level was already finished.");
    const run = toRun(runRow, await resultsOf(tx, runRow.id));

    const rows = await tx.select().from(E).where(eq(E.attemptId, a.id)).orderBy(asc(E.seq));
    const events: LevelEvent[] = rows.map((r) => ({
      seq: r.seq,
      type: r.type,
      payload: r.payload,
      clientTs: r.clientTs ?? 0,
    }));

    // The browser's clock can't run faster than the server's.
    const now = Date.now();
    const serverMs = now - a.startedAt.getTime();
    const firstTs = events.length ? events[0].clientTs : 0;
    let endTs = typeof body.endTs === "number" && Number.isFinite(body.endTs) ? body.endTs : undefined;
    if (endTs !== undefined) endTs = Math.min(endTs, firstTs + serverMs + CLOCK_SLACK_MS);
    // The words and numbers of the run's content version: the rules score the level with the
    // same numbers the browser used, and the decision log says what the player saw.
    const content = await contentDataFor(runRow.contentVersionId, tx);
    // Facilitator pauses and extra time: no more than the server gave.
    const limits = await limitsFor(tx, a, me.id, runRow.orgId);
    const r = withContent(content, () => replayLevel(a.level, run, events, { endTs, ...limits }));
    const issues = [...r.issues];
    if (r.elapsedMs > serverMs + CLOCK_SLACK_MS)
      issues.push(`clock: browser ${r.elapsedMs} ms, server ${serverMs} ms`);
    if (!r.ended)
      throw new HttpError(422, "The server's replay of this level hasn't ended.", { issues });

    const outcome = { ...r.outcome, ...(reflection ? { reflection } : {}) };
    const next = withContent(content, () => applyOutcome(run, outcome));
    const finished = next.level > 5;

    await tx
      .update(R)
      .set({
        ...columnsOf(next),
        ...(finished ? { status: "complete" as const, endedAt: new Date() } : {}),
      })
      .where(eq(R.id, run.id));
    await tx
      .update(A)
      .set({
        status: "complete",
        endedAt: new Date(),
        finalState: {
          state: r.state,
          actions: r.actions,
          gloom: r.gloom,
          elapsedMs: r.elapsedMs,
          serverMs,
          issues,
          clientOutcome: body.clientOutcome ?? null,
        },
      })
      .where(eq(A.id, a.id));

    const o = outcome;
    const result = {
      runId: run.id,
      level: a.level,
      attemptId: a.id,
      won: o.won,
      points: Math.round(o.points),
      kind: o.kind,
      shadow: o.shadow,
      badge: o.badge ?? null,
      summary: o.summary,
      skills: o.skills as Record<string, number>,
      carry: o.carry as Record<string, unknown>,
      heartGain: o.heart?.gain ?? 0,
      heartLost: o.heart?.lost ?? 0,
      disasters: o.heart?.disasters ?? 0,
    };
    const LR = schema.groveLevelResults;
    await tx
      .insert(LR)
      .values(result)
      .onConflictDoUpdate({ target: [LR.runId, LR.level], set: result });

    const RF = schema.groveReflections;
    if (reflection) {
      const values = {
        runId: run.id,
        level: a.level,
        question: withContent(content, () => SPORE_LOG[a.level].question),
        text: reflection,
      };
      await tx
        .insert(RF)
        .values(values)
        .onConflictDoUpdate({ target: [RF.runId, RF.level], set: values });
    } else {
      await tx.delete(RF).where(and(eq(RF.runId, run.id), eq(RF.level, a.level)));
    }

    const D = schema.groveDecisions;
    await tx.delete(D).where(and(eq(D.runId, run.id), eq(D.level, a.level)));
    if (r.decisions.length)
      await tx.insert(D).values(
        r.decisions.map((d) => ({
          runId: run.id,
          attemptId: a.id,
          level: d.level,
          seq: d.seq,
          promptId: d.promptId,
          promptText: d.prompt,
          optionsShown: d.optionsShown,
          chosenId: d.chosen.id,
          chosenText: d.chosen.text,
          quality: d.chosen.quality,
          style: d.chosen.style,
          effects: d.effects,
          context: { ...d.context, speaker: d.speaker },
          coaching: d.coaching,
          msToAnswer: d.msSincePrevious,
          decidedAt: new Date(d.clientTs),
        })),
      );

    const S = schema.skillObservations;
    const ref = `${run.id}:L${a.level}`;
    await tx.delete(S).where(and(eq(S.userId, me.id), eq(S.sourceRef, ref)));
    const skills = Object.entries(o.skills).filter((e): e is [string, number] => e[1] !== undefined);
    if (skills.length)
      await tx.insert(S).values(
        skills.map(([capability, score]) => ({
          userId: me.id,
          source: "grove",
          sourceRef: ref,
          capability,
          score: Math.round(score),
          level: levelOf(score),
        })),
      );

    await recordStanding(tx, me.id, me.displayName, next);
    return { run: next, outcome: o, decisions: r.decisions.length, issues };
  });
}

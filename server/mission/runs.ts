/**
 * Server-held mission runs (The Summit Window, Orbital Horizon). The browser plays on its own
 * copy of the engine for instant feedback and sends its actions in batches; the server runs
 * the same reducer on its copy, which is the record. Each batch is one short transaction with
 * no AI call and no replay from scratch: the latest state is stored on the run.
 */
import "server-only";

import { randomInt } from "node:crypto";

import { and, desc, eq, inArray, sql } from "drizzle-orm";

import { chapterOf, expeditionHealth, newGame, reducer, W, type GameAction } from "@/engine/summit/engine";
import { moveById } from "@/engine/summit/moves";
import { checksum, MISSION_GAMES, type MissionGame, type WireAction } from "@/engine/summit/sync";
import type { GameState } from "@/engine/summit/types";
import { charIds } from "@/engine/summit/world";
import { db, schema } from "@/server/db";
import { HttpError } from "@/server/grove/errors";
import type { Player } from "@/server/grove/identity";

const R = schema.missionRuns;
const A = schema.missionActions;
const T = schema.missionTalkTurns;
const D = schema.missionDays;
type Row = typeof R.$inferSelect;

/** Limits that keep one browser from flooding the database. */
const MAX_BATCH = 200;
const MAX_ACTIONS_PER_RUN = 6_000;
const MAX_ACTION_BYTES = 8_000;
/** How far the run's play clock may run ahead of the wall clock since it started. */
const TICK_SLACK_MS = 15_000;

const SYNCED = new Set<string>([
  "SET_BASELINE", "CLIMAX_CALL", "CLIMAX_DONE", "SAVE_PEER", "BEGIN_CHAPTER", "SET_PLAN",
  "PLAY_CARD", "REDRAW", "CHOOSE_EVENT", "START_MEETING", "MEETING_TURN", "END_MEETING",
  "RESOLVE_CRISIS", "LEAVE_WAR_ROOM", "SETUP_DONE", "DISMISS_REPORT", "BRIEFING_DONE",
  "USE_HINT", "SAVE_JOURNAL", "JOURNAL_DONE", "CONTINUE_FROM_CAMP", "DISMISS_TOAST",
  "READ_INBOX", "EQUIP_MEDALLION", "TICK", "BACK",
]);

export function toClient(row: Row) {
  const state = row.state as unknown as GameState;
  return {
    id: row.id,
    game: row.gameId,
    status: row.status,
    seq: row.actionCount,
    checksum: checksum(state),
    state,
  };
}

async function own(me: Player, runId: string) {
  const [row] = await db().select().from(R).where(eq(R.id, runId)).limit(1);
  if (!row || row.userId !== me.id) throw new HttpError(404, "No such run.");
  return row;
}

export async function currentRun(me: Player, game: MissionGame) {
  const [row] = await db()
    .select()
    .from(R)
    .where(and(eq(R.userId, me.id), eq(R.gameId, game), eq(R.status, "active")))
    .orderBy(desc(R.startedAt))
    .limit(1);
  return row ?? null;
}

/** A new run: the server picks the seed and the start time, so its copy is the exact one. */
export async function startRun(me: Player, game: MissionGame, crew: boolean, replace: boolean) {
  const open = await currentRun(me, game);
  if (open && !replace)
    throw new HttpError(409, "You already have a run of this game going.", { runId: open.id });
  const world = MISSION_GAMES[game];
  const seed = randomInt(1, 1_000_000_000);
  const state: GameState = {
    ...newGame(seed, world, Date.now()),
    phase: "briefing",
    crewMode: crew || undefined,
  };
  const [user] = await db()
    .select({ orgId: schema.users.orgId })
    .from(schema.users)
    .where(eq(schema.users.id, me.id))
    .limit(1);
  const row = await db().transaction(async (tx) => {
    if (open)
      await tx
        .update(R)
        .set({ status: "abandoned", updatedAt: new Date() })
        .where(and(eq(R.userId, me.id), eq(R.gameId, game), eq(R.status, "active")));
    const [made] = await tx
      .insert(R)
      .values({
        gameId: game,
        world,
        userId: me.id,
        orgId: user?.orgId ?? null,
        seed,
        mode: crew ? "crew" : "solo",
        phase: state.phase,
        state: state as unknown as Record<string, unknown>,
      })
      .returning();
    return made;
  });
  return row;
}

export async function abandonRun(me: Player, runId: string) {
  const row = await own(me, runId);
  if (row.status === "active")
    await db().update(R).set({ status: "abandoned", updatedAt: new Date() }).where(eq(R.id, runId));
}

const str = (v: unknown, max = 2_000) => (typeof v === "string" ? v.slice(0, max) : undefined);

/**
 * Turns one action from the browser into one the reducer can trust: only known types, only
 * this world's characters, and a MEETING_TURN rebuilt from the server's own talk record.
 * Returns null for an action to drop.
 */
async function trusted(
  a: WireAction,
  s: GameState,
  row: Row,
  usedTalk: Set<string>,
  tickBudget: { ms: number },
): Promise<GameAction | null> {
  if (!a || typeof a !== "object" || !SYNCED.has(a.type)) return null;
  if (JSON.stringify(a).length > MAX_ACTION_BYTES) return null;
  const w = W(s);
  const crew = new Set<string>(charIds(s));
  const isChar = (v: unknown) => typeof v === "string" && crew.has(v);

  switch (a.type) {
    case "TICK": {
      const ms = Math.max(0, Math.min(Number(a.ms) || 0, tickBudget.ms));
      tickBudget.ms -= ms;
      return ms ? { type: "TICK", ms } : null;
    }
    case "START_MEETING":
      return isChar(a.char) ? { type: "START_MEETING", char: a.char as string } : null;
    case "END_MEETING":
      return isChar(a.char)
        ? { type: "END_MEETING", char: a.char as string, turns: Math.max(0, Math.min(10, Math.round(Number(a.turns) || 0))) }
        : null;
    case "MEETING_TURN": {
      if (!isChar(a.char)) return null;
      const move = moveById(str(a.approachId, 40));
      const approach = move ? { id: move.id, title: move.label, effects: move.effects } : undefined;
      let tags: { category: string; label: string }[] = [];
      const id = str(a.talkTurnId, 40);
      if (id && /^[0-9a-f-]{36}$/i.test(id) && !usedTalk.has(id)) {
        const [turn] = await db()
          .select()
          .from(T)
          .where(and(eq(T.id, id), eq(T.runId, row.id), eq(T.charId, a.char as string), eq(T.used, false)))
          .limit(1);
        if (turn) {
          usedTalk.add(id);
          const reply = turn.reply as { psychologicalTags?: { category: string; label: string }[] };
          tags = (reply.psychologicalTags ?? []).map((t) => ({ category: t.category, label: t.label }));
        }
      }
      return { type: "MEETING_TURN", char: a.char as string, tags, approach, talkTurnId: id };
    }
    case "SETUP_DONE": {
      const leader = str(a.leader, 40);
      const crewSeats = Array.isArray(a.crew)
        ? (a.crew as { name?: unknown; seat?: unknown }[])
            .filter((c) => isChar(c?.seat))
            .slice(0, 8)
            .map((c) => ({ name: str(c.name, 24) || "Player", seat: c.seat as string }))
        : undefined;
      if (leader && !w.leaderOptions?.some((o) => o.id === leader)) return null;
      return { type: "SETUP_DONE", leader, crew: crewSeats };
    }
    case "SET_PLAN": {
      const assign: Record<string, string> = {};
      for (const [k, v] of Object.entries((a.assign ?? {}) as Record<string, unknown>).slice(0, 12))
        if (v === "you" || isChar(v)) assign[k.slice(0, 40)] = v as string;
      return { type: "SET_PLAN", assign, worry: str(a.worry, 40) ?? null };
    }
    case "SAVE_JOURNAL": {
      const answers = Array.isArray(a.answers)
        ? (a.answers as { q?: unknown; a?: unknown }[]).slice(0, 10).map((x) => ({ q: str(x?.q, 300) ?? "", a: str(x?.a) ?? "" }))
        : undefined;
      return {
        type: "SAVE_JOURNAL",
        skipped: Boolean(a.skipped),
        mood: str(a.mood, 60),
        ratings: (a.ratings ?? undefined) as never,
        change: str(a.change),
        answers,
        commitment: str(a.commitment),
      };
    }
    case "SAVE_PEER":
      return Array.isArray(a.ratings) ? ({ type: "SAVE_PEER", ratings: a.ratings.slice(0, 8) } as GameAction) : null;
    default:
      // The reducer ignores anything illegal in the current phase (cards not in hand, etc.).
      return a as unknown as GameAction;
  }
}

/** Outcome tier, then objectives, then the average of the four vitals, less hints used. */
export function rankKeyOf(s: GameState) {
  const tier = { summit: 3, partial: 2, retreat: 1 }[s.outcome ?? "retreat"] ?? 0;
  const m = s.metrics;
  const vitals = Math.round((m.trust + m.momentum + m.delivery + m.self) / 4);
  return tier * 1_000_000 + s.objectivesMet.length * 10_000 + vitals * 100 - Math.min(99, s.hintsUsed ?? 0);
}

/**
 * Applies one batch. `seq` is how many actions the browser thinks the server has; if it's
 * wrong the batch is refused with the server's count and state, and the browser adopts them.
 */
export async function applyBatch(me: Player, runId: string, seq: number, wire: unknown) {
  const row = await own(me, runId);
  if (row.status !== "active") throw new HttpError(409, "This run is over.", toClient(row));
  if (seq !== row.actionCount) throw new HttpError(409, "Out of step.", toClient(row));
  if (!Array.isArray(wire) || wire.length > MAX_BATCH) throw new HttpError(400, "Send 1–200 actions.");
  if (row.actionCount + wire.length > MAX_ACTIONS_PER_RUN) throw new HttpError(429, "This run has too many actions.");

  let s = row.state as unknown as GameState;
  const before = new Set(s.medallions ?? []);
  const usedTalk = new Set<string>();
  // Play time can't exceed the time since the run started. (Not since the last batch: a queue
  // sent after an outage arrives in several batches, close together, carrying minutes of play.)
  const tickBudget = { ms: Math.max(0, Date.now() - row.startedAt.getTime() + TICK_SLACK_MS - (s.activeMs ?? 0)) };
  const kept: { type: string; payload: Record<string, unknown> }[] = [];
  let openMeeting = row.openMeeting;
  // Progress by day (mission_days): a day starts at its plan and ends at its journal.
  const dayStarts = new Map<number, number>();
  const dayEnds = new Map<number, typeof D.$inferInsert>();
  for (const a of wire as WireAction[]) {
    const act = await trusted(a, s, row, usedTalk, tickBudget);
    if (!act) continue;
    const next = reducer(s, act);
    if (act.type === "START_MEETING" && next !== s) openMeeting = act.char;
    else if (act.type === "END_MEETING" || next.phase !== "play") openMeeting = null;
    if (next.phase === "plan" && (s.phase !== "plan" || s.chapter !== next.chapter))
      dayStarts.set(next.chapter, Math.round(next.activeMs));
    if (next.phase === "journal" && s.phase !== "journal") dayEnds.set(next.chapter, dayEndOf(row.id, next));
    s = next;
    kept.push({ type: act.type, payload: act as unknown as Record<string, unknown> });
  }

  const finished = s.phase === "debrief" && Boolean(s.outcome);
  const now = new Date();
  const earned = (s.medallions ?? []).filter((id) => !before.has(id));
  const stored = { ...s, toasts: [], deltas: {} } as unknown as Record<string, unknown>;

  const ok = await db().transaction(async (tx) => {
    // Optimistic: only if nobody else moved the run since we read it.
    const updated = await tx
      .update(R)
      .set({
        state: stored,
        phase: s.phase,
        chapter: s.chapter,
        leader: s.leader ?? null,
        openMeeting,
        activeMs: Math.round(s.activeMs),
        actionCount: row.actionCount + kept.length,
        outcome: s.outcome,
        updatedAt: now,
        ...(finished ? { status: "complete" as const, finishedAt: now } : {}),
      })
      .where(and(eq(R.id, row.id), eq(R.actionCount, row.actionCount), eq(R.status, "active")))
      .returning({ id: R.id });
    if (!updated.length) return false;
    if (kept.length)
      await tx.insert(A).values(kept.map((k, i) => ({ runId: row.id, seq: row.actionCount + i, ...k })));
    if (usedTalk.size)
      await tx.update(T).set({ used: true }).where(inArray(T.id, [...usedTalk]));
    for (const [day, activeMsStart] of dayStarts)
      await tx.insert(D).values({ runId: row.id, day, startedAt: now, activeMsStart }).onConflictDoNothing();
    for (const [, end] of dayEnds) {
      const set: Partial<typeof end> = { ...end, finishedAt: now };
      delete set.runId;
      delete set.day;
      await tx
        .insert(D)
        .values({ ...end, finishedAt: now, startedAt: now })
        .onConflictDoUpdate({ target: [D.runId, D.day], set });
    }
    if (earned.length)
      await tx
        .insert(schema.missionMedallions)
        .values(earned.map((medallionId) => ({ userId: me.id, medallionId, gameId: row.gameId, runId: row.id })))
        .onConflictDoNothing();
    if (finished) {
      const key = rankKeyOf(s);
      const S = schema.missionStandings;
      const line = {
        gameId: row.gameId,
        userId: me.id,
        runId: row.id,
        displayName: me.displayName,
        outcome: s.outcome!,
        objectives: s.objectivesMet.length,
        vitals: Math.round(expeditionHealth(s)),
        rankKey: key,
        updatedAt: now,
      };
      await tx
        .insert(S)
        .values(line)
        .onConflictDoUpdate({ target: [S.gameId, S.userId], set: line, setWhere: sql`${S.rankKey} <= ${key}` });
    }
    return true;
  });
  if (!ok) throw new HttpError(409, "Out of step.", toClient(await own(me, runId)));
  return { seq: row.actionCount + kept.length, checksum: checksum(s), status: finished ? "complete" : "active", dropped: wire.length - kept.length };
}

/** Every medallion this player has earned in any mission game (they are shared). */
/** What a day's row records when the day ends (its journal opens). */
function dayEndOf(runId: string, s: GameState): typeof D.$inferInsert {
  const results = s.plans?.[s.chapter]?.results ?? [];
  const choices = chapterOf(s)
    .crises.map((id) => s.crisisChoices[id])
    .filter(Boolean);
  return {
    runId,
    day: s.chapter,
    activeMsEnd: Math.round(s.activeMs),
    metrics: { ...s.metrics },
    objectivesMet: s.objectivesMet.length,
    crisisChoice: choices.join(",") || null,
    jobsDone: results.filter((r) => r.result !== "slip").length,
    jobsSlipped: results.filter((r) => r.result === "slip").length,
  };
}

export async function medallionsOf(me: Player, game: MissionGame) {
  const M = schema.missionMedallions;
  const rows = await db()
    .select({ id: M.medallionId })
    .from(M)
    .where(and(eq(M.userId, me.id), eq(M.gameId, game)));
  return rows.map((r) => r.id);
}

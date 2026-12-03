/**
 * One message in a 1:1, for a server-held run. Everything the prompt needs (the character, how
 * they feel now, the world's setting, what was said so far in this meeting) comes from the
 * server's own records, never from the browser, so nobody can rewrite the character or the
 * setting. Each turn is stored; the browser's MEETING_TURN then points at it by id.
 *
 * Limits keep Claude spend predictable: 6 turns per meeting (the game allows 5), 150 per run,
 * and an AI call only while the meeting is really open on the server.
 */
import "server-only";

import { and, asc, eq, sql } from "drizzle-orm";

import { characterById, W } from "@/engine/summit/engine";
import type { GameState } from "@/engine/summit/types";
import { db, schema } from "@/server/db";
import { HttpError } from "@/server/grove/errors";
import type { Player } from "@/server/grove/identity";

import { TALK_MODEL, talkTurn } from "./talk";

const R = schema.missionRuns;
const T = schema.missionTalkTurns;

const TURNS_PER_MEETING = 6;
const TURNS_PER_RUN = 150;

export async function talkForRun(me: Player, runId: string, charId: unknown, message: unknown) {
  const text = typeof message === "string" ? message.replace(/\s+/g, " ").trim().slice(0, 1200) : "";
  if (!text) throw new HttpError(400, "Say something first.");
  const [row] = await db().select().from(R).where(eq(R.id, runId)).limit(1);
  if (!row || row.userId !== me.id) throw new HttpError(404, "No such run.");
  if (row.status !== "active") throw new HttpError(409, "This run is over.");
  if (row.talkTurns >= TURNS_PER_RUN) throw new HttpError(429, "That's all the talking this run allows.");

  const s = row.state as unknown as GameState;
  const c = typeof charId === "string" ? characterById(s, charId) : undefined;
  if (!c) throw new HttpError(400, "No such crew member.");
  const live = s.chars[c.id];
  // The meeting must have been opened on the server (START_MEETING synced) during play.
  if (s.phase !== "play" || !live?.meetings || row.openMeeting !== c.id)
    throw new HttpError(409, "That conversation isn't open.");
  const meeting = live.meetings;

  const earlier = await db()
    .select({ message: T.message, reply: T.reply })
    .from(T)
    .where(and(eq(T.runId, row.id), eq(T.charId, c.id), eq(T.meeting, meeting)))
    .orderBy(asc(T.turn));
  if (earlier.length >= TURNS_PER_MEETING) throw new HttpError(429, "This conversation is over.");

  const w = W(s);
  const { reply, usage, ms, ok } = await talkTurn({
    memberId: c.id,
    memberName: c.name,
    memberRole: c.role,
    memberMood: live.mood,
    stressLevel: live.stress,
    relationship: live.relationship,
    needs: c.needs,
    stressors: c.stressors,
    communicationStyle: c.communicationStyle,
    theme: w.title,
    userMessage: text,
    conversationHistory: earlier.flatMap((t) => [
      { from: "you" as const, text: t.message },
      { from: "them" as const, text: String((t.reply as { characterReply?: string }).characterReply ?? "") },
    ]),
    worldContext: w.aiContext,
    fallbackLines: c.lines,
  });

  // Recorded outside any transaction; the AI call above is already done.
  const [saved] = await db()
    .insert(T)
    .values({
      runId: row.id,
      charId: c.id,
      meeting,
      turn: earlier.length + 1,
      message: text,
      reply: reply as unknown as Record<string, unknown>,
      source: reply.source,
    })
    .onConflictDoNothing()
    .returning({ id: T.id });
  if (!saved) throw new HttpError(409, "That message was already answered.");
  await db().update(R).set({ talkTurns: sql`${R.talkTurns} + 1` }).where(eq(R.id, row.id));
  if (usage || !ok)
    await db().insert(schema.aiCalls).values({
      userId: me.id,
      gameId: row.gameId,
      runId: row.id,
      kind: "talk",
      model: TALK_MODEL,
      inputTokens: usage?.input ?? 0,
      cachedTokens: usage?.cached ?? 0,
      outputTokens: usage?.output ?? 0,
      ms,
      ok,
    });
  return { talkTurnId: saved.id, ...reply };
}

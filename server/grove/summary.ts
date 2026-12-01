/**
 * The AI report summary: Claude reads a run's report data (every question and answer, scores,
 * reflections) and writes a short personal debrief for the player. Summaries are stored in
 * ai_reports and reused while the run's data is unchanged, so each run is summarised once.
 *
 * Needs ANTHROPIC_API_KEY on the server. Without it, `summaryConfigured()` is false and the
 * routes answer 503, and the game simply doesn't show a summary.
 */
import "server-only";

import { createHash } from "node:crypto";

import Anthropic from "@anthropic-ai/sdk";
import { and, desc, eq } from "drizzle-orm";

import { db, schema } from "@/server/db";

import { HttpError } from "./errors";
import { reportForRun } from "./report";
import type { RunRow } from "./runs";

const MODEL = "claude-opus-5-5";
/** Bump when the instructions change, so new summaries are written instead of reused. */
export const PROMPT_VERSION = "grove-summary-v3";

const SYSTEM = `You are a leadership coach writing a personal debrief for someone who has just played "Tree of Life: The Trust Grove", a five-level leadership game. In the game they were the Elder, leading five scripted mushroom characters through five situations: psychological safety (Level 1), communication (Level 2), conflict (Level 3), problem solving (Level 4) and leading under pressure (Level 5).

You will get the game's report data as JSON. It has every question the player was asked, the options they saw, the answer they chose, how the game rated that answer (good / ok / bad / neutral), the leadership style it showed (collaborate / command / avoid), what it changed, and the player's own reflections from the Spore Log. Its "howToRead" section explains the scores.

Write for the player, in the second person, as a warm, perceptive coach who watched them play and enjoyed it. They may be a student, an intern, new to their first job or already leading people; connect what they did in the grove to the groups they work and study with, without assuming they manage a team.

Make it a pleasure to read: lively, vivid and human, never like a form. Open with energy. Use short, punchy sentences mixed with longer ones, concrete images from the grove, and the occasional light touch of humour where it fits. Celebrate real wins with genuine enthusiasm. Keep it professional: no emoji, no exclamation-mark spam, no clichés like "journey" or "unlock your potential".

Ground every point in the data. When you praise or challenge something, point to the actual moment: quote the answer they chose (briefly) and say what happened next. Look for patterns across levels: the same habit showing up twice is worth more than one isolated choice. If they wrote reflections, engage with what they actually wrote. If a level wasn't played, don't comment on it. Never invent choices, quotes or numbers that aren't in the data.

Be honest and kind. Name one or two real growth areas even in a strong run; in a weak run, lead with what they did well and keep the challenge specific and doable. Don't lecture, don't list every decision, and don't restate scores the player has already seen unless a number makes a point.

Format, in Markdown, about 600–750 words:
## In short
Two or three sentences on how they led, with a memorable first line.
## In your own words
A reflection built from their journal: what they wrote in the Spore Log after each level (the "reflection" entries). Quote a phrase or two of their own words, notice what they noticed about themselves, and connect it to a choice they actually made. If their words and their choices tell different stories, say so gently. If they wrote nothing, say in one sentence that their journal is empty and invite them to write one line now; don't make anything up.
## What you learned
Three or four bullets: what this playthrough taught, each a lesson in plain words drawn from their own moments (and their journal where it fits), not a generic summary of the game.
## What you did well
Two or three points, each tied to a specific moment.
## Where to grow
One or two points, each tied to a specific moment, with what to try instead.
## You as a leader
A short portrait of the person, separate from how the game went: their natural strengths and the habits worth working on, as you would describe them to a colleague. Read it from the patterns in their choices and in what they wrote, but don't mention the game, levels, scores, characters, endings or results here, and don't let a good or bad outcome colour it. Write one sentence of portrait, then exactly these two bold labels, each followed by two or three bullets:
**Your strengths**
**Worth working on**
Phrase the second list as growth edges, not faults.
## Try this week
Three concrete actions for their real life (a class, a project group, an internship or a team), each one sentence.

Use only those seven headings. Don't mention the JSON, ids, keys, "prompts" or "the data"; talk about the game and their choices.`;

export const summaryConfigured = () =>
  !!(process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN);

let client: Anthropic | null = null;
const claude = () => (client ??= new Anthropic());

type Report = Awaited<ReturnType<typeof reportForRun>>;

/** What the model reads: the report without the time it was generated, so it hashes stably. */
const inputOf = (report: Report) => ({ ...report, generatedAt: undefined });

const hashOf = (input: unknown) =>
  createHash("sha256").update(JSON.stringify(input)).digest("hex");

/** Runs already being summarised, so two requests at once make one API call. */
const inflight = new Map<string, Promise<typeof schema.aiReports.$inferSelect>>();

async function write(runId: string, input: unknown, inputHash: string) {
  let message: Anthropic.Beta.BetaMessage;
  try {
    message = await claude().beta.messages.create({
      model: MODEL,
      max_tokens: 16000,
      output_config: { effort: "medium" },
      // If a safety classifier declines, the API retries on a fallback model in the same call.
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      system: SYSTEM,
      messages: [
        {
          role: "user",
          content: `Here is the player's report data:\n\n${JSON.stringify(input, null, 1)}\n\nWrite their debrief.`,
        },
      ],
    });
  } catch (err) {
    if (err instanceof Anthropic.AuthenticationError)
      throw new HttpError(503, "The AI summary isn't set up correctly (the API key was refused).");
    if (err instanceof Anthropic.RateLimitError)
      throw new HttpError(503, "The AI summary is busy. Try again in a minute.");
    if (err instanceof Anthropic.APIError) {
      console.error("AI summary failed:", err.status, err.message);
      throw new HttpError(502, "The AI summary couldn't be written just now.");
    }
    throw err;
  }
  if (message.stop_reason === "refusal")
    throw new HttpError(502, "The AI declined to summarise this run.");
  const summary = message.content
    .filter((b): b is Anthropic.Beta.BetaTextBlock => b.type === "text")
    .map((b) => b.text)
    .join("\n")
    .trim();
  if (!summary) throw new HttpError(502, "The AI returned an empty summary.");
  const [row] = await db()
    .insert(schema.aiReports)
    .values({ runId, model: message.model, promptVersion: PROMPT_VERSION, inputHash, summary })
    .returning();
  return row;
}

/**
 * The run's AI summary: the stored one if the run's data hasn't changed since it was written
 * (and `fresh` isn't asked for), otherwise a new one from Claude.
 */
export async function summarise(row: RunRow, playerName: string, opts: { fresh?: boolean } = {}) {
  if (!summaryConfigured())
    throw new HttpError(503, "AI summaries aren't set up on this server (no ANTHROPIC_API_KEY).");
  const report = await reportForRun(row, playerName);
  if (!report.levels.some((l) => l.played))
    throw new HttpError(409, "Finish at least one level before asking for a summary.");
  const input = inputOf(report);
  const inputHash = hashOf(input);

  if (!opts.fresh) {
    const T = schema.aiReports;
    const [existing] = await db()
      .select()
      .from(T)
      .where(
        and(eq(T.runId, row.id), eq(T.inputHash, inputHash), eq(T.promptVersion, PROMPT_VERSION)),
      )
      .orderBy(desc(T.createdAt))
      .limit(1);
    if (existing) return { report: existing, reused: true };
  }

  const key = `${row.id}:${inputHash}:${opts.fresh ? Date.now() : ""}`;
  let job = inflight.get(key);
  if (!job) {
    job = write(row.id, input, inputHash).finally(() => inflight.delete(key));
    inflight.set(key, job);
  }
  return { report: await job, reused: false };
}

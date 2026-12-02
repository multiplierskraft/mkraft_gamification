/**
 * Game content as data. A content version holds every word the game shows (keys from
 * engine/grove/text.ts), every number the rules use (engine/grove/tuning.ts), and the
 * catalogue of questions and answers built from them (the prompts tables, used by analytics
 * and the decision log). Version 1 is the code's own. Each run records the version it was
 * played with, and both the browser and the server's replay use that version's words and
 * numbers.
 *
 * Used by the seed script and the admin API, so it takes the database as an argument and
 * doesn't import the server-only connection.
 */
import { eq } from "drizzle-orm";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";

import { CAST_RULES, REPLIES } from "@/engine/grove/level1";
import { CHAIN, PHRASES } from "@/engine/grove/level2";
import { ACCORDS, ASKS, CHECK, SIDES } from "@/engine/grove/level3";
import { CAUSES, READINGS, TRUE_CAUSE } from "@/engine/grove/level4";
import { TASKS } from "@/engine/grove/level5";
import { newRun, type Run } from "@/engine/grove/run";
import { defaultTexts, withContent } from "@/engine/grove/text";
import { T, cleanTuning, defaultTuning, type Tuning } from "@/engine/grove/tuning";
import * as schema from "@/server/db/schema";

type Option = {
  id: string;
  text: string;
  quality: "good" | "ok" | "bad" | "neutral";
  style?: "collaborate" | "command" | "avoid" | null;
  effects?: Record<string, unknown>;
  coaching?: string | null;
};
type Prompt = {
  id: string;
  level: number;
  kind: string;
  text: string;
  speaker?: string | null;
  data?: Record<string, unknown>;
  options: Option[];
};

/** Every question the game asks, with its answers, from the words and numbers in place. */
export function promptsFromCode(): Prompt[] {
  const sample: Run = newRun(false);
  const full: Run = { ...sample, accord: "full" };
  return [
    {
      id: "L1.interrupt",
      level: 1,
      kind: "choice",
      text: "{by} cuts in: “{interrupt}”",
      data: {
        interrupts: Object.fromEntries(
          CAST_RULES.filter((c) => c.interrupt).map((c) => [c.id, c.interrupt]),
        ),
      },
      options: [
        { id: "wait", text: "Let {who} finish.", quality: "good", style: "collaborate", effects: { points: T.l1WaitPoints } },
        { id: "let", text: "Let {by} speak", quality: "bad", style: "avoid", effects: { points: -T.l1ShutDownPenalty } },
      ],
    },
    {
      id: "L1.reply",
      level: 1,
      kind: "choice",
      text: "{name}: “{idea}”",
      data: { ideas: Object.fromEntries(CAST_RULES.map((c) => [c.id, c.idea])) },
      options: REPLIES.map((r) => ({
        id: r.id,
        text: r.label,
        quality: r.good ? "good" : "bad",
        style: r.id === "more" || r.id === "why" ? "collaborate" : r.id === "notnow" ? "avoid" : "command",
        effects: {
          points: r.good
            ? `+${T.l1FirstTryPoints} first try, +${T.l1RetryPoints} after a repair`
            : -T.l1ShutDownPenalty,
        },
        coaching: r.coach,
      })),
    },
    {
      id: "L2.phrase",
      level: 2,
      kind: "choice",
      text: "{name}: “I'm listening. What did Morel see?”",
      data: { originalChain: CHAIN, chainAndOrderVaryByRun: true },
      options: PHRASES.map((p) => ({
        id: p.id,
        text: p.label,
        quality: p.id === "plain" ? "good" : "bad",
        style: p.id === "plain" ? "collaborate" : p.id === "jargon" ? "command" : "avoid",
        effects: {
          points:
            p.id === "plain" ? T.l2PlainPoints : p.id === "jargon" ? -T.l2JargonPenalty : -T.l2VaguePenalty,
        },
        coaching: p.coach,
      })),
    },
    {
      id: "L2.check",
      level: 2,
      kind: "choice",
      text: "{name} says back: “{echo}”",
      options: [
        { id: "confirm", text: "Yes, that's it.", quality: "neutral" },
        { id: "correct", text: "Not quite — here it is again.", quality: "neutral" },
      ],
    },
    {
      id: "L3.ask",
      level: 3,
      kind: "choice",
      text: "{name}: “{said}”",
      data: { sides: SIDES },
      options: ASKS.map((a) => ({
        id: a.id,
        text: a.label,
        quality: a.id === "need" ? "good" : "bad",
        style: a.shadow,
        coaching: a.coach,
      })),
    },
    {
      id: "L3.check",
      level: 3,
      kind: "choice",
      text: CHECK.prompt,
      options: CHECK.options.map((o) => ({
        id: o.id,
        text: o.label,
        quality: o.id === "needs" ? "good" : "bad",
        coaching: o.coach,
      })),
    },
    {
      id: "L3.accord",
      level: 3,
      kind: "choice",
      text: "Propose an accord to Chanterelle and Bracket.",
      options: ACCORDS.map((a) => ({
        id: a.id,
        text: a.label,
        quality: a.id === "spring" ? "good" : a.id === "half" ? "ok" : "bad",
        style: a.id === "spring" ? "collaborate" : "command",
        effects: { needs: a.needs ?? [] },
      })),
    },
    {
      id: "L4.gather",
      level: 4,
      kind: "choice",
      text: "Gather evidence: ask the whole grove, or go to the clue board?",
      options: [
        { id: "askAll", text: "Who has something we haven't heard?", quality: "good", effects: { tests: -1 } },
        { id: "toPick", text: "Go to the clue board", quality: "neutral" },
      ],
    },
    {
      id: "L4.pick",
      level: 4,
      kind: "multi",
      text: "Pick the three most likely causes to test.",
      data: { trueCause: TRUE_CAUSE, readings: READINGS },
      options: CAUSES.map((c) => ({
        id: c.id,
        text: c.text,
        quality: c.id === TRUE_CAUSE ? "good" : "neutral",
        effects: { result: c.result },
      })),
    },
    {
      id: "L4.test",
      level: 4,
      kind: "choice",
      text: "Test: {cause}",
      options: [
        { id: "small", text: "Small, safe test", quality: "good", effects: { wrong: -T.l4SmallMissPenalty } },
        { id: "big", text: "Big test", quality: "bad", effects: { wrong: -T.l4BigMissPenalty } },
      ],
    },
    {
      id: "L4.next",
      level: 4,
      kind: "choice",
      text: "The tests so far: rethink the list, or stop testing?",
      options: [
        { id: "rethink", text: "None of these? Rethink your three", quality: "good" },
        { id: "giveUp", text: "Stop testing", quality: "bad" },
      ],
    },
    ...TASKS.map(
      (t): Prompt => ({
        id: `L5.${t.id}`,
        level: 5,
        kind: "choice",
        text: `${t.title}. ${t.prompt}`,
        speaker: t.at,
        data: {
          variants:
            t.id === "water"
              ? { withSpring: t.choices(full).map((c) => c.label), without: t.choices(sample).map((c) => c.label) }
              : undefined,
        },
        options: t.choices(full).map((c) => ({
          id: c.id,
          text: c.label,
          quality: c.quality,
          style: c.shadow,
          coaching: c.line,
        })),
      }),
    ),
    {
      id: "L5.rest",
      level: 5,
      kind: "action",
      text: "Pause to celebrate (+energy, once)?",
      options: [{ id: "rest", text: "Pause to celebrate", quality: "neutral", effects: { energy: T.restEnergy, dark: T.restDark } }],
    },
  ];
}

export type ContentConfig = { texts: Record<string, string>; tuning: Tuning };

/**
 * A stored version's numbers, ready to publish again: only the numbers the game still has, and
 * only valid ones. Versions made before numbers were editable kept a read-only copy with some
 * other keys; those are dropped, and what's left equals the code's numbers.
 */
export function storedTuning(t: unknown): Tuning {
  const out = defaultTuning();
  if (!t || typeof t !== "object") return out;
  for (const [k, v] of Object.entries(t)) {
    const one = cleanTuning({ [k]: v });
    if (!one.errors.length) (out as Record<string, number>)[k] = v as number;
  }
  return out;
}

/** Checks a set of words against the game's keys. Missing keys keep the code's words. */
export function cleanTexts(input: unknown): { texts: Record<string, string>; errors: string[] } {
  const errors: string[] = [];
  const known = defaultTexts();
  const texts = { ...known };
  if (!input || typeof input !== "object" || Array.isArray(input))
    return { texts, errors: ["texts must be an object of key: text"] };
  for (const [k, v] of Object.entries(input)) {
    if (!(k in known)) errors.push(`unknown key: ${k}`);
    else if (typeof v !== "string") errors.push(`not text: ${k}`);
    else if (v.length > 2_000) errors.push(`too long: ${k}`);
    else texts[k] = v;
  }
  return { texts, errors };
}

type Db = PgDatabase<PgQueryResultHKT, typeof schema>;

/**
 * Publishes a new content version with these words and numbers (and retires the one before).
 * Numbers left out are the code's.
 */
export async function publishVersion(
  db: Db,
  label: string,
  texts: Record<string, string>,
  tuning: Tuning = defaultTuning(),
) {
  const prompts = withContent({ texts, tuning }, promptsFromCode);
  const config: ContentConfig = { texts, tuning };
  const cv = schema.contentVersions;
  return db.transaction(async (tx) => {
    await tx.update(cv).set({ status: "retired" }).where(eq(cv.status, "published"));
    const [v] = await tx
      .insert(cv)
      .values({ label, status: "published", config, publishedAt: new Date() })
      .returning();
    await tx.insert(schema.prompts).values(
      prompts.map((p) => ({
        contentVersionId: v.id,
        id: p.id,
        level: p.level,
        kind: p.kind,
        text: p.text,
        speaker: p.speaker ?? null,
        data: p.data ?? null,
      })),
    );
    await tx.insert(schema.promptOptions).values(
      prompts.flatMap((p) =>
        p.options.map((o, i) => ({
          contentVersionId: v.id,
          promptId: p.id,
          id: o.id,
          position: i,
          text: o.text,
          quality: o.quality,
          style: o.style ?? null,
          effects: o.effects ?? {},
          coaching: o.coaching ?? null,
        })),
      ),
    );
    return { id: v.id, prompts: prompts.length, texts: Object.keys(texts).length };
  });
}

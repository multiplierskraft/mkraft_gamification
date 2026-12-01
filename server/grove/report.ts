/**
 * The report data for one run: every question the player was asked and what they answered,
 * level by level, with scores, reflections and totals. This JSON is what an AI model reads to
 * write the final report summary, so it carries labels and meanings, not only numbers.
 */
import "server-only";

import { MENDS } from "@/engine/grove/forest";

import { and, asc, desc, eq, inArray } from "drizzle-orm";

import { LESSON } from "@/engine/grove/content";
import { CAST_RULES } from "@/engine/grove/level1";
import {
  BADGES,
  ENDINGS,
  LEVELS,
  badgesOf,
  groveScore,
  healthOf,
  shadowOf,
} from "@/engine/grove/run";
import { withContent } from "@/engine/grove/text";
import { db, schema } from "@/server/db";

import type { Player } from "./identity";
import { resultsOf, runFor, toRun, type RunRow } from "./runs";
import { contentDataFor } from "./texts";

const pct = (n: number, total: number) =>
  total ? Math.round((n / total) * 100) / 100 : 0;

export async function reportData(me: Player, runId: string) {
  const row = await runFor(db(), me.id, runId);
  return reportForRun(row, me.displayName);
}

/** The report for any run (the admin screen uses this directly). */
export async function reportForRun(row: RunRow, playerName: string) {
  const q = db();
  const run = toRun(row, await resultsOf(q, row.id));

  const D = schema.groveDecisions;
  const decisions = await q
    .select()
    .from(D)
    .where(eq(D.runId, row.id))
    .orderBy(asc(D.level), asc(D.seq));

  const LR = schema.groveLevelResults;
  const A = schema.groveLevelAttempts;
  const results = await q.select().from(LR).where(eq(LR.runId, row.id));
  const attemptIds = results.map((r) => r.attemptId);
  const attempts = attemptIds.length
    ? await q.select().from(A).where(inArray(A.id, attemptIds))
    : [];
  const allAttempts = await q
    .select({ level: A.level, status: A.status })
    .from(A)
    .where(eq(A.runId, row.id));

  const RF = schema.groveReflections;
  const reflections = await q.select().from(RF).where(eq(RF.runId, row.id));

  const content = await contentDataFor(row.contentVersionId);
  // Words from the run's content version: building the report is synchronous from here.
  return withContent(content, () => build());

  function build() {
    const shadow = shadowOf(run);
    const styleTotal = shadow.collaborate + shadow.command + shadow.avoid;
    const score = groveScore(run);

    return {
      schema: "grove.report.v1",
      generatedAt: new Date().toISOString(),
      howToRead: {
        game: "Tree of Life: The Trust Grove, a five-level leadership game. The player is the Elder, leading five scripted mushroom characters.",
        health:
          "Heartwood health is the main score, 0–100. It starts at 20; each level adds up to 16 for skill shown and loses 4 per Gloom disaster.",
        endings:
          "bloom: health ≥ 80 and Level 5 won. flicker: health ≥ 50. dark: below 50.",
        quality:
          "Each answer is rated good, ok, bad or neutral by the game's own rules.",
        style:
          "collaborate / command / avoid: the leadership style each answer shows.",
        skillScore: "0–100 per level, from the game's scoring rules.",
        unfinished:
          "A level can be left with objectives undone; they carry forward as unfinished business (promptId mend.*) that can be resolved in a later level. Gloom still circling at a level's end follows the player, and poor choices leave rot (0–100) in the forest.",
        reflection: "What the player wrote in their journal (the Spore Log) after the level, in their own words.",
      },
      player: { name: playerName },
      run: {
        id: row.id,
        status: row.status,
        relaxed: row.relaxed,
        contentVersion: row.contentVersionId,
        startedAt: row.startedAt.toISOString(),
        endedAt: row.endedAt?.toISOString() ?? null,
        levelsFinished: run.results.length,
        ending: run.ending ?? null,
        endingTitle: run.ending ? ENDINGS[run.ending].title : null,
        health: healthOf(run),
        points: score.base,
        energyLeft: run.energy,
        sprintBonus: run.growthBonus,
        hiddenFinds: run.perks ?? [],
        forestRot: run.forest?.blight ?? 0,
        stillUnfinished: (run.forest?.threads ?? []).map((t) => ({ id: t.id, fromLevel: t.level, what: MENDS[t.id].summary })),
      },
      levels: LEVELS.map((l) => {
        const o = run.results.find((x) => x.level === l.n);
        const res = results.find((x) => x.level === l.n);
        const att = attempts.find((x) => x.id === res?.attemptId);
        const fs = (att?.finalState ?? {}) as {
          elapsedMs?: number;
          actions?: Record<string, number>;
        };
        const refl = reflections.find((x) => x.level === l.n);
        return {
          level: l.n,
          name: l.name,
          skill: l.skill,
          played: !!o,
          attempts: allAttempts.filter((x) => x.level === l.n).length,
          won: o?.won ?? null,
          skillScore: o ? (Object.values(o.skills)[0] ?? null) : null,
          points: o?.points ?? null,
          summary: o?.summary ?? null,
          badge: o?.badge ?? null,
          heartwood: o?.heart ?? null,
          style: o?.shadow ?? null,
          durationMs: fs.elapsedMs ?? null,
          actions: fs.actions ?? null,
          lesson: LESSON[l.n],
          decisions: decisions
            .filter((d) => d.level === l.n)
            .map((d) => ({
              seq: d.seq,
              at: d.decidedAt.toISOString(),
              msSincePrevious: d.msToAnswer,
              promptId: d.promptId,
              prompt: d.promptText,
              optionsShown: d.optionsShown,
              chosen: {
                id: d.chosenId,
                text: d.chosenText,
                quality: d.quality,
                style: d.style,
              },
              effects: d.effects,
              coaching: d.coaching,
              context: d.context,
            })),
          reflection: refl
            ? { question: refl.question, text: refl.text }
            : null,
        };
      }),
      totals: {
        decisions: decisions.length,
        quality: {
          good: decisions.filter((d) => d.quality === "good").length,
          ok: decisions.filter((d) => d.quality === "ok").length,
          bad: decisions.filter((d) => d.quality === "bad").length,
          neutral: decisions.filter((d) => d.quality === "neutral").length,
        },
        styleMix: {
          collaborate: pct(shadow.collaborate, styleTotal),
          command: pct(shadow.command, styleTotal),
          avoid: pct(shadow.avoid, styleTotal),
        },
        badges: badgesOf(run),
        badgesPossible: BADGES.map((b) => ({ name: b.id, how: b.how })),
        finalTrust: Object.fromEntries(
          CAST_RULES.map((c) => [c.name, run.trust[c.id]]),
        ),
        cluesHeld: run.clues.length,
      },
    };
  }
}

export async function latestAiReport(me: Player, runId: string) {
  await runFor(db(), me.id, runId);
  return latestAiReportFor(runId);
}

export async function latestAiReportFor(runId: string) {
  const T = schema.aiReports;
  const [r] = await db()
    .select()
    .from(T)
    .where(and(eq(T.runId, runId)))
    .orderBy(desc(T.createdAt))
    .limit(1);
  return r ?? null;
}

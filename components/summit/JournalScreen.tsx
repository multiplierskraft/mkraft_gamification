import { ArrowRight, BookOpen, Flame, Repeat, Sparkles } from "lucide-react";
import { useState } from "react";

import { ContourField } from "@/components/summit/ContourField";
import { chapterOf } from "@/engine/summit/engine";
import type { Capability, GameState } from "@/engine/summit/types";
import { CAPABILITIES } from "@/engine/summit/world";
import { cn } from "@/lib/utils";

import { DeltaChips, HudButton, Ornament, useWorld } from "./meta";

/** One open question per capability: no right answer, and nothing a single word can answer. */
const QUESTIONS: Record<Capability, string> = {
  empathy: "Whose feelings did you notice today, and whose did you miss? What told you?",
  coaching:
    "When did you hand someone an answer they could have found themselves? What could you have asked instead?",
  strategy:
    "Which choice today was for the long game, and which was just to get through the day? Would you swap any?",
  delegation:
    "What did you hold on to that someone else could have owned? What stopped you letting go?",
  communication:
    "Where might people have heard something different from what you meant? How could you check?",
  risk: "Which risk did you accept today without saying it out loud? Who else should have known?",
  integrity:
    "Was there a moment when the easy option and the right option split? What did you do, and why?",
  resilience: "How did your own energy shape your decisions today? What will you protect tomorrow?",
  safety:
    "Who spoke up today, and who stayed quiet? What did you do that made it easier or harder?",
  conflict: "Where did people disagree today? What did each side really need, and did you find it?",
  problemSolving:
    "Which problem did you rush to fix? What would you have learned by testing something small first?",
};

const MIN_ANSWER = 15;

/**
 * End-of-day reflection (What? → So what? → Now what?). A few minutes of open-ended
 * questions about the day just played; never scored.
 */
export function JournalScreen({
  s,
  onSave,
  onDone,
}: {
  s: GameState;
  onSave: (entry: {
    skipped: boolean;
    ratings?: Partial<Record<Capability, number>>;
    answers?: { q: string; a: string }[];
    commitment?: string;
  }) => void;
  onDone: () => void;
}) {
  const w = useWorld();
  const ch = chapterOf(s);
  const saved = s.journal?.find((j) => j.chapter === ch.index);
  const [ratings, setRatings] = useState<Partial<Record<Capability, number>>>({});
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [commit, setCommit] = useState("");
  const streak = (s.journal ?? []).filter((j) => !j.skipped).length;

  const moments = s.log
    .filter((l) => l.chapter === ch.index && (l.kind === "decision" || l.kind === "crisis"))
    .map((l) => ({
      l,
      impact: Object.values(l.effects ?? {}).reduce((a, v) => a + Math.abs(v ?? 0), 0),
    }))
    .sort((a, b) => b.impact - a.impact)
    .slice(0, 2)
    .map((x) => x.l);
  const echo = s.log.find((l) => l.chapter === ch.index && l.kind === "consequence");
  // The day's biggest moment first, then one question for each skill the day trained.
  const questions = [
    ...(moments[0]
      ? [
          `Think about “${moments[0].title}”. What were you trying to achieve, and what would you do differently now?`,
        ]
      : []),
    ...ch.focus.map((cap) => QUESTIONS[cap]),
  ];
  const written = questions.filter((q) => (answers[q] ?? "").trim().length >= MIN_ANSWER).length;
  const ready = written > 0;

  if (saved && !saved.skipped) {
    return (
      <Shell>
        <div className="hud-label text-[0.78rem] text-gold-soft">
          {ch.day.split(" · ")[0]} reflection · saved
        </div>
        <h1 className="mt-2 font-display text-4xl text-ivory">Your coach replied</h1>
        <div className="hud-panel animate-rise-in mt-6 rounded-2xl border-gold/40 p-6">
          <div className="eyebrow mb-2 flex items-center gap-1.5 text-gold-soft">
            <Sparkles className="h-3.5 w-3.5" /> Learning coach
          </div>
          <p className="font-display text-2xl leading-snug text-ivory">{saved.coachReply}</p>
          <p className="mt-3 text-[0.86rem] text-muted-foreground">
            No need to answer now — carry the question into tomorrow.
          </p>
        </div>
        {saved.commitment && (
          <div className="mt-4 rounded-xl border border-white/10 bg-black/25 p-4">
            <div className="eyebrow mb-1">Your commitment</div>
            <p className="text-[0.95rem] text-ivory/90">“{saved.commitment}”</p>
          </div>
        )}
        <div className="mt-6 flex items-center justify-between">
          <span className="flex items-center gap-1.5 text-[0.8rem] text-gold-soft">
            <Flame className="h-4 w-4" /> {streak}-day reflection streak
          </span>
          <ContinueButton s={s} onClick={onDone} />
        </div>
      </Shell>
    );
  }

  return (
    <Shell>
      <div className="flex items-center justify-between">
        <div className="hud-label text-[0.78rem] text-gold-soft">
          {w.title} · {ch.day.split(" · ")[0]} reflection · about 2 minutes
        </div>
        {streak > 0 && (
          <span className="flex items-center gap-1 text-[0.84rem] text-gold-soft">
            <Flame className="h-3.5 w-3.5" /> {streak}-day streak
          </span>
        )}
      </div>
      <h1 className="mt-2 font-display text-4xl leading-tight text-ivory">
        Before you move on — what did today teach you?
      </h1>

      {/* 1 · What happened */}
      <section className="mt-7">
        <Ornament>1 · What happened</Ornament>
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          {moments.map((m) => (
            <div key={m.id} className="hud-panel rounded-xl p-3">
              <div className="text-[0.85rem] font-semibold text-ivory">{m.title}</div>
              <p className="mt-0.5 line-clamp-2 text-[0.84rem] text-muted-foreground">{m.detail}</p>
              <div className="mt-1.5">
                <DeltaChips effects={m.effects} size="xs" />
              </div>
            </div>
          ))}
        </div>
        {echo && (
          <p className="mt-2 flex items-center gap-1.5 text-[0.86rem] text-sky-200">
            <Repeat className="h-3.5 w-3.5" /> {echo.causedBy} came back: {echo.title}
          </p>
        )}
      </section>

      {/* 2 · So what */}
      <section className="mt-7">
        <Ornament>2 · So what</Ornament>
        <p className="mt-3 text-[0.88rem] leading-relaxed text-muted-foreground">
          There are no right answers. Write a sentence or two for at least one question — the more
          honest, the more useful your debrief.
        </p>
        <div className="mt-3 space-y-3">
          {questions.map((q, i) => (
            <label key={q} className="block rounded-xl border border-white/10 bg-black/25 p-3">
              <span className="flex gap-2 text-[0.95rem] leading-snug text-ivory">
                <span className="font-mono text-[0.8rem] text-gold">Q{i + 1}</span>
                {q}
              </span>
              <textarea
                value={answers[q] ?? ""}
                onChange={(e) => setAnswers((a) => ({ ...a, [q]: e.target.value }))}
                rows={3}
                placeholder="Write freely…"
                className="mt-2 w-full resize-y rounded-lg border border-white/15 bg-black/30 px-3 py-2 text-sm text-ivory placeholder:text-muted-foreground/60 focus:border-gold/60 focus:outline-none"
              />
            </label>
          ))}
        </div>

        <details className="mt-4 rounded-xl border border-white/10 bg-black/20 p-3">
          <summary className="cursor-pointer text-[0.86rem] text-ivory/85">
            Optional: rate yourself on today's two skills (1 = rarely, 5 = reliably under pressure)
          </summary>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            {ch.focus.map((cap) => (
              <div key={cap}>
                <div className="text-[0.85rem] text-ivory">
                  <span className="font-semibold">{CAPABILITIES[cap].label}</span>
                </div>
                <div className="mt-2 flex gap-1.5">
                  {[1, 2, 3, 4, 5].map((n) => (
                    <HudButton
                      key={n}
                      onClick={() => setRatings((r) => ({ ...r, [cap]: n }))}
                      aria-label={`${n} out of 5`}
                      aria-pressed={ratings[cap] === n}
                      className={cn(
                        "grid h-9 w-9 place-items-center rounded-lg border font-mono text-sm transition-colors",
                        (ratings[cap] ?? 0) >= n
                          ? "border-gold bg-gold/20 text-gold"
                          : "border-white/15 text-muted-foreground hover:border-gold/40",
                      )}
                    >
                      {n}
                    </HudButton>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </details>
      </section>

      {/* 3 · Now what */}
      <section className="mt-7">
        <Ornament>3 · Now what</Ornament>
        <label className="mt-3 block">
          <span className="text-[0.85rem] text-ivory">
            This week at work, I will use {CAPABILITIES[ch.focus[0]].label.toLowerCase()} when…
          </span>
          <input
            value={commit}
            onChange={(e) => setCommit(e.target.value)}
            placeholder="e.g. …my next 1:1 with someone who's gone quiet."
            className="mt-1.5 w-full rounded-xl border border-white/15 bg-black/30 px-3 py-2.5 text-sm text-ivory placeholder:text-muted-foreground/60 focus:border-gold/60 focus:outline-none"
          />
        </label>
      </section>

      <div className="mt-8 flex flex-wrap items-center justify-end gap-3">
        <div className="flex items-center gap-3">
          <span className="text-[0.82rem] text-muted-foreground">
            Private to you · never scored
          </span>
          <HudButton
            sound="open"
            disabled={!ready}
            onClick={() =>
              onSave({
                skipped: false,
                ratings,
                answers: questions.map((q) => ({ q, a: answers[q] ?? "" })),
                commitment: commit.trim() || undefined,
              })
            }
            className="flex items-center gap-2 rounded-full border border-gold bg-gold/90 px-6 py-2.5 text-background hover:bg-gold disabled:border-white/10 disabled:bg-transparent disabled:text-muted-foreground"
          >
            <BookOpen className="h-4 w-4" />
            <span className="hud-label text-xs font-semibold">Save reflection</span>
          </HudButton>
        </div>
      </div>
      {!ready && (
        <p className="mt-2 text-right text-[0.8rem] text-muted-foreground">
          Answer at least one question (a sentence or two) to save.
        </p>
      )}
    </Shell>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative min-h-screen w-full overflow-x-hidden bg-background">
      <ContourField />
      <div className="relative z-10 mx-auto max-w-3xl px-6 pb-16 pt-20">{children}</div>
    </div>
  );
}

function ContinueButton({ s, onClick }: { s: GameState; onClick: () => void }) {
  const w = useWorld();
  const next = w.chapters[s.chapter + 1];
  return (
    <HudButton
      sound="open"
      onClick={onClick}
      className="flex items-center gap-2 rounded-full border border-gold bg-gold/90 px-6 py-2.5 text-background hover:bg-gold"
    >
      <span className="hud-label text-xs font-semibold">
        {s.outcome || !next ? "See your debrief" : `On to ${next.day.split(" · ")[0]}`}
      </span>
      <ArrowRight className="h-4 w-4" />
    </HudButton>
  );
}

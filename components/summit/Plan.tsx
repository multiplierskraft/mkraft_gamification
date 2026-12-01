import {
  AlertTriangle,
  ArrowRight,
  Check,
  Eye,
  HelpCircle,
  Minus,
  Moon,
  User,
  UserX,
  X,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { chapterOf, ownerName, planFit } from "@/engine/summit/engine";
import type {
  CharId,
  DayPlanState,
  GameState,
  PlanOwner,
  PlanResult,
  PlanTask,
} from "@/engine/summit/types";
import { cn } from "@/lib/utils";

import { Glossed } from "./Glossed";
import { Avatar, DeltaChips, HudButton, Portrait, useWorld } from "./meta";
import { LeaderTag } from "./Crew";
import { WorldScene } from "./WorldScene";

const stressTone = (n: number) => (n >= 70 ? "bg-fall" : n >= 55 ? "bg-amber-300" : "bg-rise");

const FIT_UI = {
  best: { label: "Strong fit", cls: "border-rise/50 text-rise" },
  ok: { label: "Workable", cls: "border-white/25 text-ivory/80" },
  poor: { label: "Risky fit", cls: "border-fall/50 text-fall" },
  self: { label: "You, not the team", cls: "border-amber-300/50 text-amber-300" },
  none: { label: "No owner", cls: "border-fall/50 text-fall" },
} as const;

const RESULT_UI = {
  win: { label: "Went well", icon: Check, cls: "text-rise", border: "border-rise/30 bg-rise/5" },
  ok: { label: "Got done", icon: Minus, cls: "text-ivory/80", border: "border-white/10" },
  slip: { label: "Slipped", icon: X, cls: "text-fall", border: "border-fall/30 bg-fall/5" },
} as const;

/** Before the day starts: hand out the day's jobs, then say which one worries you. */
export function PlanScreen({
  s,
  onLock,
  onHint,
}: {
  s: GameState;
  onLock: (assign: Record<string, PlanOwner>, worry: string | null) => void;
  onHint: () => void;
}) {
  const w = useWorld();
  const ch = chapterOf(s);
  const plan = ch.plan!;
  const [assign, setAssign] = useState<Record<string, PlanOwner>>({});
  const [held, setHeld] = useState<PlanOwner | null>(null);
  const [worry, setWorry] = useState<string | null | undefined>(undefined);
  const [showFit, setShowFit] = useState(false);

  const out = new Map(
    [...(plan.out ?? []), ...(s.sidelined?.[ch.index] ?? [])].map((o) => [o.id, o.why]),
  );
  const taskOf = (id: CharId) => plan.tasks.find((t) => assign[t.id] === id);
  const unowned = plan.tasks.filter((t) => !assign[t.id]).length;
  // 1 · hand out the jobs, 2 · predict the risky one, 3 · lock it in.
  const step = worry !== undefined ? 3 : unowned === 0 ? 2 : 1;
  const predictionRef = useRef<HTMLDivElement>(null);
  const lockRef = useRef<HTMLDivElement>(null);
  const prevStep = useRef(step);
  useEffect(() => {
    if (step > prevStep.current)
      (step === 2 ? predictionRef : lockRef).current?.scrollIntoView({
        behavior: "smooth",
        block: "center",
      });
    prevStep.current = step;
  }, [step]);

  const place = (taskId: string, who: PlanOwner) => {
    setAssign((prev) => {
      const next = { ...prev };
      // A person can hold one job; you can take as many as you like.
      if (who !== "you") for (const k of Object.keys(next)) if (next[k] === who) delete next[k];
      next[taskId] = who;
      return next;
    });
    setHeld(null);
  };
  const clear = (taskId: string) =>
    setAssign((prev) => {
      const next = { ...prev };
      delete next[taskId];
      return next;
    });

  return (
    <div className="relative min-h-screen overflow-x-hidden">
      <WorldScene level={s.camp} progress={0} pressure={ch.weather} className="!fixed inset-0" />
      <div className="pointer-events-none fixed inset-0 bg-background/85" />

      <div className="relative z-10 mx-auto flex min-h-screen max-w-6xl flex-col px-5 pt-20 pb-10">
        <header className="animate-rise-in">
          <div className="eyebrow flex flex-wrap items-center gap-3 text-gold">
            {ch.day} · Plan the day
            <LeaderTag s={s} className="normal-case tracking-normal" />
          </div>
          <h1 className="mt-1 font-display text-4xl leading-tight text-ivory">
            Who does what today?
          </h1>
          <p className="mt-1 max-w-2xl text-[0.98rem] leading-relaxed text-ivory/80">
            <Glossed text={plan.intro} />
          </p>
          <ol className="mt-4 flex flex-wrap gap-2" aria-label="Steps">
            {[
              {
                // Moving on with jobs unowned is allowed, but it's flagged rather than ticked.
                label:
                  unowned > 0 && step > 1
                    ? `${unowned} job${unowned === 1 ? " has" : "s have"} no owner and will slip`
                    : `Give each job an owner (${plan.tasks.length - unowned}/${plan.tasks.length})`,
                done: unowned === 0,
                warn: unowned > 0 && step > 1,
              },
              { label: "Predict which job could slip", done: worry !== undefined, warn: false },
              { label: "Lock the plan", done: false, warn: false },
            ].map(({ label, done, warn }, n) => (
              <li
                key={n}
                aria-current={step === n + 1 ? "step" : undefined}
                className={cn(
                  "flex items-center gap-2 rounded-full border px-3 py-1 text-[0.84rem]",
                  warn
                    ? "border-amber-400/60 bg-amber-400/10 text-amber-300"
                    : step === n + 1
                      ? "border-gold bg-gold/15 text-gold"
                      : done
                        ? "border-white/15 text-ivory/60"
                        : "border-white/10 text-muted-foreground",
                )}
              >
                <span className="grid h-5 w-5 place-items-center rounded-full border border-current font-mono text-[0.72rem]">
                  {warn ? "!" : done ? "✓" : n + 1}
                </span>
                {label}
              </li>
            ))}
          </ol>
        </header>

        <div className="mt-5 grid flex-1 gap-5 lg:grid-cols-[300px_1fr]">
          {/* The bench */}
          <section className="animate-rise-in" style={{ animationDelay: "0.1s" }}>
            <div className="eyebrow mb-2">{w.teamLabel} · pick a person, then a job</div>
            <div className="space-y-2">
              {w.characters.map((m) => {
                const c = s.chars[m.id];
                const why = out.get(m.id);
                const on = taskOf(m.id);
                return (
                  <button
                    key={m.id}
                    type="button"
                    data-crew={m.id}
                    disabled={Boolean(why)}
                    draggable={!why}
                    onDragStart={(e) => {
                      e.dataTransfer.setData("text/plain", m.id);
                      setHeld(m.id);
                    }}
                    onClick={() => setHeld(held === m.id ? null : m.id)}
                    className={cn(
                      "hud-panel flex w-full cursor-grab items-center gap-3 rounded-xl p-2.5 text-left transition-colors active:cursor-grabbing disabled:cursor-not-allowed disabled:opacity-50",
                      held === m.id ? "border-gold ring-1 ring-gold" : "hover:border-gold/50",
                    )}
                  >
                    <Portrait id={m.id} size={40} ring={c.relationship} />
                    <span className="min-w-0 flex-1">
                      <span className="flex items-baseline justify-between gap-2">
                        <span className="truncate text-[0.95rem] font-semibold text-ivory">
                          {m.name}
                        </span>
                        <span className="shrink-0 text-[0.78rem] text-muted-foreground">
                          {c.mood}
                        </span>
                      </span>
                      <span className="block truncate text-[0.82rem] text-muted-foreground">
                        {m.role}
                      </span>
                      {why ? (
                        <span className="mt-1 block text-[0.8rem] text-fall">{why}</span>
                      ) : (
                        <span className="mt-1 flex items-center gap-2">
                          <span className="text-[0.75rem] text-muted-foreground">Stress</span>
                          <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/10">
                            <span
                              className={cn("block h-full rounded-full", stressTone(c.stress))}
                              style={{ width: `${c.stress}%` }}
                            />
                          </span>
                        </span>
                      )}
                      {!why && (
                        <span
                          className={cn(
                            "mt-1 flex items-center gap-1 text-[0.8rem]",
                            on ? "text-gold" : "text-muted-foreground",
                          )}
                        >
                          {on ? (
                            <>
                              <Check className="h-3 w-3" /> {on.label}
                            </>
                          ) : (
                            <>
                              <Moon className="h-3 w-3" /> Resting today (recovers stress)
                            </>
                          )}
                        </span>
                      )}
                    </span>
                  </button>
                );
              })}

              <button
                type="button"
                data-crew="you"
                draggable
                onDragStart={(e) => {
                  e.dataTransfer.setData("text/plain", "you");
                  setHeld("you");
                }}
                onClick={() => setHeld(held === "you" ? null : "you")}
                className={cn(
                  "flex w-full cursor-grab items-center gap-3 rounded-xl border border-dashed border-white/25 p-2.5 text-left transition-colors",
                  held === "you" ? "border-gold ring-1 ring-gold" : "hover:border-gold/50",
                )}
              >
                <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full border border-white/20 text-ivory/80">
                  <User className="h-5 w-5" />
                </span>
                <span>
                  <span className="block text-[0.95rem] font-semibold text-ivory">
                    Do it yourself
                  </span>
                  <span className="block text-[0.82rem] leading-snug text-muted-foreground">
                    It gets done. It costs your {w.metrics.self.label.toLowerCase()}, and nobody
                    leads while you do it.
                  </span>
                </span>
              </button>
            </div>
          </section>

          {/* The jobs */}
          <section className="animate-rise-in" style={{ animationDelay: "0.2s" }}>
            <div className="mb-2 flex items-center justify-between">
              <div className="eyebrow">Today's jobs</div>
              <HudButton
                onClick={() => {
                  if (!showFit) onHint();
                  setShowFit(!showFit);
                }}
                className="flex items-center gap-1.5 rounded-full border border-white/20 px-3 py-1 text-[0.82rem] text-ivory/85 hover:border-gold/60 hover:text-ivory"
              >
                <HelpCircle className="h-3.5 w-3.5" />
                {showFit ? "Hide fit" : "Hint: show fit"}
              </HudButton>
            </div>
            <div className="grid gap-3 md:grid-cols-3">
              {plan.tasks.map((t, n) => (
                <TaskCard
                  key={t.id}
                  s={s}
                  task={t}
                  n={n}
                  owner={assign[t.id] ?? null}
                  held={held}
                  showFit={showFit}
                  onPlace={(who) => place(t.id, who)}
                  onClear={() => clear(t.id)}
                />
              ))}
            </div>

            {/* The prediction */}
            <div
              ref={predictionRef}
              className={cn(
                "hud-panel mt-4 rounded-xl p-4 transition-shadow",
                step === 2 && "animate-glow ring-2 ring-gold",
              )}
            >
              <div className="eyebrow flex items-center gap-1.5 text-gold">
                <Eye className="h-3.5 w-3.5" /> Your prediction
                {step === 2 && (
                  <span className="ml-2 rounded-full bg-gold px-2 py-0.5 text-[0.7rem] text-background">
                    Next step
                  </span>
                )}
              </div>
              <p className="mt-1 text-[0.95rem] text-ivory">
                Which job are you most worried about today?
              </p>
              <p className="text-[0.84rem] leading-snug text-muted-foreground">
                You'll keep an eye on that one. If it starts to slip, you'll catch it early. If it
                was fine all along, you'll have hovered over someone who didn't need it.
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                {plan.tasks.map((t) => (
                  <WorryChip
                    key={t.id}
                    on={worry === t.id}
                    onClick={() => setWorry(t.id)}
                    data-worry={t.id}
                  >
                    {t.label}
                  </WorryChip>
                ))}
                <WorryChip on={worry === null} onClick={() => setWorry(null)} data-worry="none">
                  None. I trust this plan
                </WorryChip>
              </div>
            </div>

            <div ref={lockRef} className="mt-4 flex flex-wrap items-center gap-3">
              <HudButton
                sound="open"
                disabled={worry === undefined}
                onClick={() => onLock(assign, worry ?? null)}
                className={cn(
                  "flex items-center gap-3 rounded-full border border-gold bg-gold/90 px-6 py-3 text-background hover:bg-gold disabled:border-white/15 disabled:bg-white/10 disabled:text-muted-foreground",
                  step === 3 && "animate-glow",
                )}
              >
                <span className="hud-label text-sm font-semibold">Lock the plan</span>
                <ArrowRight className="h-4 w-4" />
              </HudButton>
              <span className="text-[0.86rem] text-muted-foreground">
                {worry === undefined
                  ? "Make your prediction to continue."
                  : unowned > 0
                    ? `${unowned} job${unowned === 1 ? " has" : "s have"} no owner. Unowned jobs slip.`
                    : "Each job plays out during the day. You'll see how it went as it happens."}
              </span>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}

function WorryChip({
  on,
  children,
  ...rest
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { on: boolean }) {
  return (
    <HudButton
      {...rest}
      aria-pressed={on}
      className={cn(
        "rounded-full border px-3.5 py-1.5 text-[0.88rem] transition-colors",
        on
          ? "border-gold bg-gold/15 text-ivory"
          : "border-white/20 text-ivory/80 hover:border-gold/50",
      )}
    >
      {children}
    </HudButton>
  );
}

function TaskCard({
  s,
  task,
  n,
  owner,
  held,
  showFit,
  onPlace,
  onClear,
}: {
  s: GameState;
  task: PlanTask;
  n: number;
  owner: PlanOwner | null;
  held: PlanOwner | null;
  showFit: boolean;
  onPlace: (who: PlanOwner) => void;
  onClear: () => void;
}) {
  const w = useWorld();
  const [over, setOver] = useState(false);
  const m = owner && owner !== "you" ? w.characters.find((c) => c.id === owner) : undefined;
  const c = owner && owner !== "you" ? s.chars[owner] : undefined;
  const fit = FIT_UI[planFit(task, owner)];
  return (
    <div
      data-task={task.id}
      onDragOver={(e) => {
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        const id = e.dataTransfer.getData("text/plain");
        if (id) onPlace(id);
      }}
      onClick={() => held && onPlace(held)}
      className={cn(
        "hud-panel flex flex-col rounded-xl p-4 transition-colors",
        (over || held) && "cursor-pointer border-gold/70",
        over && "bg-gold/10",
      )}
    >
      <div className="text-[0.8rem] text-muted-foreground">Job {n + 1}</div>
      <h3 className="font-display text-[1.35rem] leading-tight text-ivory">{task.label}</h3>
      <p className="mt-1 text-[0.88rem] leading-snug text-ivory/75">
        <Glossed text={task.detail} />
      </p>
      <div className="mt-3 rounded-lg border border-gold/25 bg-gold/5 p-2.5">
        <div className="text-[0.75rem] font-semibold text-gold">It needs</div>
        <p className="text-[0.86rem] leading-snug text-ivory/90">
          <Glossed text={task.needs} />
        </p>
      </div>

      <div className="mt-auto pt-3">
        {owner ? (
          <div className="flex items-center gap-2.5 rounded-lg border border-white/15 bg-black/20 p-2">
            {m ? (
              <Avatar c={m} size={36} />
            ) : (
              <span className="grid h-9 w-9 place-items-center rounded-full border border-white/20 text-ivory/80">
                <User className="h-4 w-4" />
              </span>
            )}
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[0.9rem] font-semibold text-ivory">
                {m ? m.name : "You"}
              </span>
              {showFit && (
                <span
                  className={cn(
                    "mt-0.5 inline-block rounded border px-1.5 text-[0.75rem]",
                    fit.cls,
                  )}
                >
                  {fit.label}
                  {c && c.stress >= 70 ? " · overstretched" : ""}
                  {c && c.stress < 70 && c.relationship < 40 ? " · low trust" : ""}
                </span>
              )}
            </span>
            <button
              type="button"
              aria-label={`Remove ${m ? m.name : "yourself"} from ${task.label}`}
              onClick={(e) => {
                e.stopPropagation();
                onClear();
              }}
              className="grid h-7 w-7 place-items-center rounded-full text-muted-foreground hover:bg-white/10 hover:text-ivory"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        ) : (
          <div
            className={cn(
              "grid h-[54px] place-items-center rounded-lg border border-dashed text-[0.86rem]",
              held ? "border-gold/70 text-gold" : "border-white/20 text-muted-foreground",
            )}
          >
            {held
              ? `Give this to ${held === "you" ? "yourself" : ownerName(s, held)}`
              : "No owner yet"}
          </div>
        )}
      </div>
    </div>
  );
}

/** During the day: who is on what, and how each job turned out as it lands. */
/**
 * Today's jobs, tracked live: who owns each one, when it reports back, and how it went.
 * Each job resolves after one scene (job 1 after scene 1, and so on), right here in place.
 */
export function PlanStrip({ s }: { s: GameState }) {
  const w = useWorld();
  const ch = chapterOf(s);
  const plan = s.plans?.[ch.index];
  if (!ch.plan || !plan) return null;
  const done = plan.results.length;
  const latest = plan.results.at(-1)?.taskId;
  return (
    <aside className="hud-panel pointer-events-auto mb-2 w-[270px] rounded-xl p-2.5">
      <div className="flex items-baseline justify-between">
        <span className="hud-label text-[0.72rem] text-gold-soft">Today's jobs</span>
        <span className="font-mono text-[0.68rem] text-muted-foreground">
          {done}/{ch.plan.tasks.length} reported
        </span>
      </div>
      <p className="mb-1.5 text-[0.7rem] leading-snug text-muted-foreground">
        Handed out this morning. One job reports back after each scene.
      </p>
      <ul className="space-y-1.5">
        {ch.plan.tasks.map((t, i) => {
          const who = plan.assign[t.id] ?? null;
          const r = plan.results.find((x) => x.taskId === t.id);
          const m = who && who !== "you" ? w.characters.find((c) => c.id === who) : undefined;
          const ui = r ? RESULT_UI[r.result] : null;
          const watched = plan.worry === t.id;
          const isLatest = r && r.taskId === latest;
          return (
            <li
              key={t.id}
              className={cn(
                "rounded-lg border p-1.5",
                ui ? ui.border : !who ? "border-amber-400/30 bg-amber-400/5" : "border-white/10",
                isLatest && "animate-rise-in",
              )}
              title={r ? r.line : t.detail}
            >
              <div className="flex items-start gap-2">
                {m ? (
                  <Avatar c={m} size={24} />
                ) : who === "you" ? (
                  <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full border border-gold/50 text-gold">
                    <User className="h-3 w-3" />
                  </span>
                ) : (
                  <span
                    className="grid h-6 w-6 shrink-0 place-items-center rounded-full border border-dashed border-amber-400/60 text-amber-300"
                    aria-label="No owner"
                  >
                    <UserX className="h-3 w-3" />
                  </span>
                )}
                <span className="min-w-0 flex-1">
                  <span className="line-clamp-2 text-[0.8rem] leading-tight text-ivory">
                    {t.label}
                  </span>
                  <span
                    className={cn(
                      "mt-0.5 flex flex-wrap items-center gap-x-1 text-[0.72rem] leading-tight",
                      ui ? ui.cls : !who && !watched ? "text-amber-300" : "text-muted-foreground",
                    )}
                  >
                    {ui ? (
                      <>
                        <ui.icon className="h-3 w-3" /> {ui.label}
                        {r?.caught && <span className="text-gold-soft">· you caught it</span>}
                      </>
                    ) : !who ? (
                      <>
                        <AlertTriangle className="h-3 w-3" />
                        {watched ? "No owner · you're watching it" : "No owner · it will slip"}
                      </>
                    ) : (
                      <>
                        <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-gold" />
                        {who === "you" ? "You" : ownerName(s, who)} · reports after scene {i + 1}
                      </>
                    )}
                    {watched && !r && (
                      <span className="inline-flex items-center gap-0.5 text-gold">
                        <Eye className="h-3 w-3" /> watching
                      </span>
                    )}
                  </span>
                </span>
              </div>
              {r && (
                <div className="mt-1 pl-8">
                  <DeltaChips effects={r.effects} size="xs" labeled />
                  {isLatest && (
                    <p className="mt-1 line-clamp-2 text-[0.7rem] leading-snug text-muted-foreground">
                      {r.line}
                    </p>
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </aside>
  );
}

/** What the player predicted, set against what happened. */
export function predictionVerdict(plan: DayPlanState): {
  tone: "good" | "bad" | "neutral";
  text: string;
} {
  const slipped = plan.results.filter((r) => r.result === "slip");
  const watched = plan.results.find((r) => r.taskId === plan.worry);
  if (watched?.caught)
    return {
      tone: "good",
      text: `You predicted “${watched.label}” was the weak point. You were right, and being ready for it stopped it slipping.`,
    };
  if (watched && watched.result === "win")
    return {
      tone: "neutral",
      text: `You were most worried about “${watched.label}”. It was in good hands all along, and your hovering cost a little trust.${slipped.length ? ` The job that actually slipped was “${slipped[0].label}”.` : ""}`,
    };
  if (watched)
    return {
      tone: slipped.length ? "bad" : "neutral",
      text: slipped.length
        ? `You watched “${watched.label}”, but the job that slipped was “${slipped[0].label}”.`
        : `You watched “${watched.label}”. It got done without drama.`,
    };
  return slipped.length
    ? {
        tone: "bad",
        text: `You predicted nothing would go wrong. “${slipped[0].label}” slipped, and nobody was watching it.`,
      }
    : { tone: "good", text: "You trusted the plan and didn't hover. It held." };
}

/** End of day: the plan, the prediction and what actually happened. */
export function PlanReveal({ s }: { s: GameState }) {
  const w = useWorld();
  const ch = chapterOf(s);
  const plan = s.plans?.[ch.index];
  if (!ch.plan || !plan || !plan.results.length) return null;
  const verdict = predictionVerdict(plan);
  return (
    <div className="mt-5">
      <div className="eyebrow text-gold-soft">Your plan · what happened</div>
      <div
        className={cn(
          "mt-2 flex items-start gap-2 rounded-lg border p-3 text-[0.9rem] leading-snug",
          verdict.tone === "good"
            ? "border-rise/40 bg-rise/10 text-ivory"
            : verdict.tone === "bad"
              ? "border-fall/40 bg-fall/10 text-ivory"
              : "border-white/15 text-ivory/90",
        )}
      >
        <Eye className="mt-0.5 h-4 w-4 shrink-0 text-gold" />
        <span>
          <span className="font-semibold">Prediction vs reality. </span>
          {verdict.text}
        </span>
      </div>
      <ul className="mt-2 space-y-2">
        {plan.results.map((r) => (
          <ResultRow key={r.taskId} s={s} r={r} />
        ))}
      </ul>
      {plan.rested.length > 0 && (
        <p className="mt-2 flex items-center gap-1.5 text-[0.84rem] text-muted-foreground">
          <Moon className="h-3.5 w-3.5" />
          Rested today:{" "}
          {plan.rested.map((id) => w.characters.find((c) => c.id === id)?.name ?? id).join(", ")}
        </p>
      )}
    </div>
  );
}

function ResultRow({ s, r }: { s: GameState; r: PlanResult }) {
  const w = useWorld();
  const ui = RESULT_UI[r.result];
  const m = r.who && r.who !== "you" ? w.characters.find((c) => c.id === r.who) : undefined;
  return (
    <li className={cn("rounded-lg border p-3", ui.border)}>
      <div className="flex items-center gap-2">
        {m ? (
          <Avatar c={m} size={28} />
        ) : (
          <span className="grid h-7 w-7 place-items-center rounded-full border border-white/20 text-ivory/70">
            {r.who === "you" ? <User className="h-3.5 w-3.5" /> : <X className="h-3.5 w-3.5" />}
          </span>
        )}
        <span className="min-w-0 flex-1 text-[0.9rem] font-semibold text-ivory">
          {r.label}
          <span className="font-normal text-muted-foreground">
            {" "}
            · {r.who ? (r.who === "you" ? "you" : ownerName(s, r.who)) : "no owner"}
          </span>
        </span>
        <span className={cn("flex items-center gap-1 text-[0.82rem] font-semibold", ui.cls)}>
          <ui.icon className="h-3.5 w-3.5" /> {ui.label}
        </span>
      </div>
      <p className="mt-1.5 text-[0.86rem] leading-snug text-ivory/85">{r.line}</p>
      {r.why && <p className="mt-1 text-[0.82rem] leading-snug text-amber-300">{r.why}</p>}
      <div className="mt-1.5">
        <DeltaChips effects={r.effects} size="xs" />
      </div>
    </li>
  );
}

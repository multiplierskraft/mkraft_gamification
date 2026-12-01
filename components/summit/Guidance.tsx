import {
  ArrowRight,
  Flag,
  HelpCircle,
  Repeat,
  Sparkles,
  TrendingDown,
  TrendingUp,
  X,
} from "lucide-react";
import { metricIcon } from "@/components/summit/icons";
import { useEffect, useState } from "react";

import { chapterOf, outlook, SUCCESS_FLOOR, W } from "@/engine/summit/engine";
import type { GameState, MetricKey, Metrics } from "@/engine/summit/types";
import { CAPABILITIES } from "@/engine/summit/world";
import { cn } from "@/lib/utils";

import { Glossed } from "./Glossed";
import { DeltaChips, HudButton, METRIC_KEYS, Portrait, useWorld } from "./meta";

const OUTLOOK_TONE = {
  summit: "border-rise/50 bg-rise/10 text-rise",
  partial: "border-amber-300/50 bg-amber-300/10 text-amber-200",
  retreat: "border-fall/50 bg-fall/10 text-fall",
} as const;

/** "If the mission ended now…" — the verdict rule, made visible every round. */
export function OutlookStrip({ s }: { s: GameState }) {
  const w = useWorld();
  const o = outlook(s);
  const weak = w.metrics[o.weakest];
  const hint =
    o.outcome === "summit"
      ? "Keep every vital above 40 to hold this."
      : o.weakestValue < SUCCESS_FLOOR
        ? `${weak.label} is at ${o.weakestValue} — lift it above ${SUCCESS_FLOOR} to aim higher.`
        : `Raise your weakest vitals (${weak.short} ${o.weakestValue}) to aim higher.`;
  const echoes = s.pending;
  return (
    <div className="pointer-events-auto mx-auto flex w-fit max-w-3xl flex-col items-center gap-2">
      <div className="hud-panel flex items-center gap-2 rounded-full px-4 py-1.5">
        <Flag className="h-3.5 w-3.5 shrink-0 text-gold" />
        <span className="text-[0.88rem] text-ivory/90">{w.goal}</span>
      </div>
      <div className="flex flex-wrap items-center justify-center gap-2">
        <span
          className={cn("rounded-full border px-3 py-1 text-[0.84rem]", OUTLOOK_TONE[o.outcome])}
          title="The final verdict needs overall health ≥ 68 and every vital ≥ 40."
        >
          <span className="hud-label mr-1.5 text-[0.7rem] opacity-80">If it ended now</span>
          {w.outcomes[o.outcome].title}
        </span>
        <span className="text-[0.82rem] text-muted-foreground">{hint}</span>
        {echoes.length > 0 && (
          <span
            className="flex items-center gap-1 rounded-full border border-sky-300/30 px-2.5 py-1 text-[0.8rem] text-sky-200/90"
            title={echoes.map((e) => `“${e.sourceTitle}”`).join("\n")}
          >
            <Repeat className="h-3 w-3" />
            {echoes.length} past decision{echoes.length > 1 ? "s" : ""} will echo
          </span>
        )}
      </div>
    </div>
  );
}

function VitalChange({ k, before, after }: { k: MetricKey; before: number; after: number }) {
  const w = useWorld();
  const ui = w.metrics[k];
  const Icon = metricIcon(ui.icon);
  const [shown, setShown] = useState(before);
  useEffect(() => {
    const id = setTimeout(() => setShown(after), 250);
    return () => clearTimeout(id);
  }, [after]);
  const d = after - before;
  return (
    <div className="grid grid-cols-[130px_minmax(0,1fr)_64px] items-center gap-3">
      <span className="flex items-center gap-2 text-[0.8rem] text-ivory/90">
        <Icon className="h-4 w-4" style={{ color: ui.color }} /> {ui.label}
      </span>
      <span className="relative h-2.5 overflow-hidden rounded-full bg-white/10">
        <span
          className="absolute inset-y-0 left-0 rounded-full transition-[width] duration-1000 ease-out"
          style={{ width: `${shown}%`, background: ui.color }}
        />
        <span
          className="absolute inset-y-0 w-px bg-fall/80"
          style={{ left: `${SUCCESS_FLOOR}%` }}
          title="Danger line: below 40 costs you the full success"
        />
      </span>
      <span className="hud-num text-right text-sm">
        <span className="text-muted-foreground">{before}→</span>
        <span className="text-ivory">{after}</span>
        <span className={cn("ml-1 text-xs", d > 0 ? "text-rise" : "text-fall")}>
          {d > 0 ? `+${d}` : d}
        </span>
      </span>
    </div>
  );
}

/** After every decision: what you chose, what changed, who reacted, and what's coming. */
export function RoundReport({ s, onContinue }: { s: GameState; onContinue: () => void }) {
  const w = useWorld();
  const r = s.report;
  if (!r) return null;
  const changed = METRIC_KEYS.filter((k) => r.after[k] !== r.before[k]);
  const todayFocus = chapterOf(s).focus;
  const focus = r.evidence.filter((e) => todayFocus.includes(e.cap));
  const noticed = focus.length ? null : r.evidence[0];
  const o = outlook(s);
  const ch = chapterOf(s);
  const next =
    s.phase === "crisis"
      ? `Enter the ${w.crisisRoomName}`
      : s.activeEvent
        ? "Something just happened →"
        : `Round ${Math.min(s.roundInChapter + 1, ch.rounds)} of ${ch.rounds}`;

  return (
    <div className="fixed inset-0 z-[45] grid place-items-center overflow-y-auto bg-black/70 p-4 backdrop-blur-[3px] animate-fade-in">
      <div
        className="hud-panel animate-rise-in relative my-6 w-full max-w-2xl rounded-2xl p-6"
        role="dialog"
        aria-label="Round report"
      >
        <div className="hud-label text-[0.72rem] text-gold-soft">
          {r.kind === "decision" ? "Your decision" : "Your response"}
        </div>
        <h2 className="mt-1 font-display text-3xl leading-tight text-ivory">{r.title}</h2>
        <p className="mt-2 font-display text-lg leading-snug text-ivory/80">
          “<Glossed text={r.result} />”
        </p>

        <section className="mt-5">
          <div className="eyebrow mb-2">What changed</div>
          {changed.length ? (
            <div className="space-y-2">
              {changed.map((k) => (
                <VitalChange key={k} k={k} before={r.before[k]} after={r.after[k]} />
              ))}
            </div>
          ) : (
            <p className="text-[0.8rem] text-muted-foreground">
              No immediate change to your vitals — watch how people took it.
            </p>
          )}
        </section>

        {r.people.length > 0 && (
          <section className="mt-5">
            <div className="eyebrow mb-2">How people took it</div>
            <div className="flex flex-wrap gap-2">
              {r.people.map((p) => {
                const c = w.characters.find((x) => x.id === p.id);
                return (
                  <div
                    key={p.id}
                    className="flex items-center gap-2 rounded-full border border-white/10 bg-black/25 py-1 pl-1 pr-3"
                  >
                    <Portrait id={p.id} size={28} />
                    <span className="text-[0.86rem] text-ivory">
                      {c?.name.split(" ").slice(-2).join(" ")}
                    </span>
                    {p.relationship !== 0 && (
                      <span
                        className={cn(
                          "flex items-center gap-0.5 font-mono text-[0.78rem]",
                          p.relationship > 0 ? "text-rise" : "text-fall",
                        )}
                      >
                        {p.relationship > 0 ? (
                          <TrendingUp className="h-3 w-3" />
                        ) : (
                          <TrendingDown className="h-3 w-3" />
                        )}
                        trust {p.relationship > 0 ? "+" : ""}
                        {p.relationship}
                      </span>
                    )}
                    {p.stress !== 0 && (
                      <span
                        className={cn(
                          "font-mono text-[0.78rem]",
                          p.stress < 0 ? "text-rise" : "text-fall",
                        )}
                      >
                        stress {p.stress > 0 ? "+" : ""}
                        {p.stress}
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {(r.echoesPlanted > 0 || focus.length > 0 || noticed) && (
          <section className="mt-5 grid gap-2 sm:grid-cols-2">
            {r.echoesPlanted > 0 && (
              <div className="rounded-lg border border-sky-300/30 bg-sky-300/5 p-3">
                <div className="eyebrow mb-1 flex items-center gap-1.5 text-sky-200">
                  <Repeat className="h-3 w-3" /> This will come back
                </div>
                <p className="text-[0.88rem] text-ivory/85">
                  This decision set something in motion. It will surface in a later round.
                </p>
              </div>
            )}
            {focus.length > 0 && (
              <div className="rounded-lg border border-gold/40 bg-gold/5 p-3">
                <div className="eyebrow mb-1 flex items-center gap-1.5 text-gold-soft">
                  <Sparkles className="h-3 w-3" /> Today's skill in action
                </div>
                {focus.map((e) => (
                  <p key={e.note} className="text-[0.88rem] text-ivory/85">
                    <span className="font-semibold">{CAPABILITIES[e.cap].label}: </span>
                    <span className={e.weight > 0 ? "text-rise" : "text-fall"}>
                      {e.weight > 0 ? "▲" : "▼"}
                    </span>{" "}
                    {e.note}
                  </p>
                ))}
              </div>
            )}
            {noticed && (
              <div className="rounded-lg border border-white/10 bg-black/25 p-3">
                <div className="eyebrow mb-1 flex items-center gap-1.5">
                  <Sparkles className="h-3 w-3" /> The coach noticed
                </div>
                <p className="text-[0.88rem] text-ivory/85">
                  <span className={noticed.weight > 0 ? "text-rise" : "text-fall"}>
                    {noticed.weight > 0 ? "▲" : "▼"}
                  </span>{" "}
                  {CAPABILITIES[noticed.cap].label}: {noticed.note}
                </p>
              </div>
            )}
          </section>
        )}

        {r.meanwhile.length > 0 && (
          <section className="mt-5">
            <div className="eyebrow mb-2">Meanwhile</div>
            <ul className="space-y-2">
              {r.meanwhile.map((t) => (
                <li
                  key={t.id}
                  className={cn(
                    "rounded-lg border p-3 text-[0.8rem]",
                    t.tone === "bad"
                      ? "border-fall/30 bg-fall/5"
                      : t.tone === "good"
                        ? "border-rise/30 bg-rise/5"
                        : "border-white/10",
                  )}
                >
                  <div className="flex items-center gap-1.5 font-semibold text-ivory">
                    {t.kind === "consequence" && <Repeat className="h-3.5 w-3.5 text-sky-200" />}
                    {t.kind === "consequence" ? "An earlier decision came back: " : ""}
                    {t.title}
                  </div>
                  <p className="mt-0.5 text-muted-foreground">
                    <Glossed text={t.text} />
                  </p>
                  {t.effects && (
                    <div className="mt-1.5">
                      <DeltaChips effects={t.effects} size="xs" />
                    </div>
                  )}
                </li>
              ))}
            </ul>
          </section>
        )}

        <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--hud-line)] pt-4">
          <span
            className={cn("rounded-full border px-3 py-1 text-[0.84rem]", OUTLOOK_TONE[o.outcome])}
          >
            <span className="hud-label mr-1.5 text-[0.7rem] opacity-80">If it ended now</span>
            {W(s).outcomes[o.outcome].title}
          </span>
          <HudButton
            sound="open"
            onClick={onContinue}
            autoFocus
            className="flex items-center gap-2 rounded-full border border-gold bg-gold/90 px-5 py-2.5 text-background hover:bg-gold"
          >
            <span className="hud-label text-xs font-semibold">{next}</span>
            <ArrowRight className="h-4 w-4" />
          </HudButton>
        </div>
      </div>
    </div>
  );
}

const TUTORIAL_KEY = "aarohan.tutorial.v1";

/** A four-step first-time walkthrough of the play screen. */
export function FirstTimeGuide() {
  const w = useWorld();
  const [open, setOpen] = useState(false);
  useEffect(() => {
    try {
      if (!localStorage.getItem(TUTORIAL_KEY)) setOpen(true);
    } catch {
      /* storage unavailable: skip the guide */
    }
  }, []);
  const close = () => {
    try {
      localStorage.setItem(TUTORIAL_KEY, "1");
    } catch {
      /* ignore */
    }
    setOpen(false);
  };
  if (!open) return null;
  const steps = [
    [
      "Read the scene, pick one card",
      "Each day is 3 short scenes and a crisis. Hover a card to preview who and what it affects.",
    ],
    [
      "Watch what happens",
      "Your choice plays out live: vitals move, people react. Keep every vital above the red line.",
    ],
    [
      "Stuck? Ask for a hint",
      "The Hint button gives a guiding question, the team's view, then the trade-offs. Never the answer.",
    ],
    [w.teamLabel, "Open a person to talk privately (1 token) and unlock what only they know."],
  ];
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/70 p-4 backdrop-blur-sm animate-fade-in">
      <div
        className="hud-panel w-full max-w-lg rounded-2xl p-6"
        role="dialog"
        aria-label="How to play"
      >
        <div className="hud-label flex items-center gap-1.5 text-[0.75rem] text-gold-soft">
          <HelpCircle className="h-3.5 w-3.5" /> How this works
        </div>
        <ol className="mt-4 space-y-3">
          {steps.map(([t, d], i) => (
            <li key={t} className="flex gap-3">
              <span className="hud-medallion grid h-8 w-8 shrink-0 place-items-center font-mono text-xs text-gold">
                {i + 1}
              </span>
              <div>
                <div className="text-sm font-semibold text-ivory">{t}</div>
                <p className="text-[0.8rem] leading-snug text-muted-foreground">{d}</p>
              </div>
            </li>
          ))}
        </ol>
        <p className="mt-4 text-[0.86rem] text-muted-foreground">
          Some choices echo days later. There's no right answer — only trade-offs you can see
          coming.
        </p>
        <HudButton
          sound="open"
          onClick={close}
          className="mt-5 flex w-full items-center justify-center gap-2 rounded-full border border-gold bg-gold/90 px-5 py-2.5 text-background hover:bg-gold"
        >
          <span className="hud-label text-xs font-semibold">Got it — let's play</span>
        </HudButton>
      </div>
    </div>
  );
}

/**
 * Plays a decision's consequence on screen for a few seconds instead of a blocking report:
 * what happened, who reacted, whether it will echo. Details stay one tap away.
 */
export function ConsequenceBanner({
  s,
  onDetails,
  onDone,
}: {
  s: GameState;
  onDetails: () => void;
  onDone: () => void;
}) {
  const w = useWorld();
  const r = s.report;
  // Stays until the player closes it: reading the result is part of the decision.
  if (!r) return null;
  const net = METRIC_KEYS.reduce((a, k) => a + (r.after[k] - r.before[k]), 0);
  const points: Partial<Metrics> = {};
  for (const k of METRIC_KEYS) if (r.after[k] !== r.before[k]) points[k] = r.after[k] - r.before[k];
  const tone = net > 1 ? "good" : net < -1 ? "bad" : "neutral";
  return (
    <>
      <div
        key={`edge-${r.id}`}
        className={cn(
          "pointer-events-none fixed inset-0 z-30 animate-fade-in",
          tone === "good" ? "rise-edge" : tone === "bad" ? "danger-edge" : "",
        )}
        style={{ animation: "fade-in 0.3s ease-out both, fade-out 1.6s ease-in 1s forwards" }}
      />
      <div
        key={r.id}
        className="hud-panel animate-rise-in fixed left-1/2 top-[132px] z-40 w-[min(92vw,620px)] -translate-x-1/2 overflow-hidden rounded-2xl"
        role="status"
      >
        <div className="p-4">
          <div className="flex items-start justify-between gap-3">
            <div className="hud-label text-[0.72rem] text-gold-soft">
              {r.kind === "decision" ? "You decided" : "You responded"}
            </div>
            <button
              onClick={onDone}
              className="-mr-1 -mt-1 rounded p-1 text-muted-foreground hover:text-ivory"
              aria-label="Close"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="font-display text-xl leading-tight text-ivory">{r.title}</div>
          <p className="mt-1 text-[0.85rem] leading-snug text-ivory/80">
            “<Glossed text={r.result} />”
          </p>
          {Object.keys(points).length > 0 ? (
            <div className="mt-2.5 flex flex-wrap items-center gap-2">
              <span className="hud-label text-[0.68rem] text-muted-foreground">Points</span>
              <DeltaChips effects={points} labeled />
            </div>
          ) : (
            <p className="mt-2 text-[0.8rem] text-muted-foreground">
              No points moved. Watch how people took it.
            </p>
          )}
          {r.meanwhile.length > 0 && (
            <ul className="mt-2.5 space-y-1.5 border-t border-white/10 pt-2.5">
              {r.meanwhile.slice(0, 2).map((t) => (
                <li key={t.id} className="text-[0.84rem] leading-snug">
                  <span
                    className={cn(
                      "font-semibold",
                      t.tone === "good"
                        ? "text-rise"
                        : t.tone === "bad"
                          ? "text-fall"
                          : "text-ivory",
                    )}
                  >
                    Meanwhile · {t.title}.
                  </span>{" "}
                  <span className="text-ivory/75">
                    <Glossed text={t.text} />
                  </span>
                  {t.source && (
                    <span className="text-muted-foreground"> (echo of “{t.source}”)</span>
                  )}
                </li>
              ))}
            </ul>
          )}
          <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
            {r.people.map((p) => {
              const c = w.characters.find((x) => x.id === p.id);
              if (!c || p.relationship === 0) return null;
              return (
                <span
                  key={p.id}
                  className={cn(
                    "flex items-center gap-1 rounded-full border py-0.5 pl-0.5 pr-2 text-[0.8rem]",
                    p.relationship > 0 ? "border-rise/40 text-rise" : "border-fall/40 text-fall",
                  )}
                >
                  <Portrait id={p.id} size={18} />
                  {c.name.split(" ").filter((x) => x !== "Dr.")[0]}{" "}
                  {p.relationship > 0 ? "trusts you more" : "trusts you less"}
                </span>
              );
            })}
            {r.echoesPlanted > 0 && (
              <span className="flex items-center gap-1 rounded-full border border-sky-300/40 px-2 py-0.5 text-[0.8rem] text-sky-200">
                <Repeat className="h-3 w-3" /> this will come back
              </span>
            )}
            <button
              onClick={onDetails}
              className="ml-auto text-[0.82rem] text-gold-soft underline-offset-4 hover:text-gold hover:underline"
            >
              Details
            </button>
            <button
              onClick={onDone}
              className="rounded-full border border-gold/60 px-3 py-0.5 text-[0.82rem] text-gold hover:bg-gold/10"
            >
              Continue →
            </button>
          </div>
        </div>
      </div>
    </>
  );
}

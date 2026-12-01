import {
  AlertTriangle,
  Compass,
  ArrowRight,
  Check,
  Clock,
  Lightbulb,
  MessageCircle,
  Scale,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { chapterOf, crisisById, W } from "@/engine/summit/engine";
import { sfx } from "@/components/summit/sound";
import type { Crisis, GameState } from "@/engine/summit/types";
import { cn } from "@/lib/utils";

import { Glossed } from "./Glossed";
import { Avatar, DeltaChips, HudButton, Ornament, useWorld } from "./meta";
import { GoalBanner } from "./Cinematics";

const cleanLabel = (l: string) => l.replace(/^Option [A-D]:\s*/, "");

/**
 * The crisis decision moment (War Room / Command Tent).
 * Brief → pick a card → commit → see what happened → next decision.
 */
export function CrisisRoom({
  s,
  onResolve,
  onExit,
}: {
  s: GameState;
  onResolve: (crisisId: string, optionId: string) => void;
  onExit: () => void;
}) {
  const world = useWorld();
  const ch = chapterOf(s);
  const crises = ch.crises.map((id) => crisisById(s, id)).filter((c): c is Crisis => Boolean(c));
  const firstOpen = crises.find((c) => !s.crisisChoices[c.id]);
  // After committing we stay on the resolved crisis to show its outcome.
  const [reviewing, setReviewing] = useState<string | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const outcomeRef = useRef<HTMLElement>(null);
  useEffect(() => {
    if (reviewing) outcomeRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [reviewing]);

  const crisis =
    (reviewing ? crises.find((c) => c.id === reviewing) : firstOpen) ?? crises[crises.length - 1];
  if (!crisis) return null;
  const idx = crises.indexOf(crisis);
  const chosen = s.crisisChoices[crisis.id];
  const outcome = chosen ? crisis.outcomes[chosen] : null;
  const applied = chosen
    ? s.log.find((l) => l.kind === "crisis" && l.sourceId === chosen)?.effects
    : undefined;
  const allDone = crises.every((c) => s.crisisChoices[c.id]);
  const nextMilestone = W(s).chapters[ch.index + 1]?.day.split(" · ")[0];

  // Match stakeholder labels like "Mei (Science)" to "Dr. Mei Lin" by any meaningful name part.
  const nameParts = (n: string) =>
    n
      .toLowerCase()
      .split(" ")
      .filter((p) => p.length > 2 && p !== "dr.");
  const mentions = (st: string, name: string) =>
    nameParts(name).some((p) => st.toLowerCase().includes(p));
  const people = world.characters.filter((c) =>
    crisis.stakeholders.some((st) => mentions(st, c.name)),
  );
  const others = crisis.stakeholders.filter((st) => !people.some((p) => mentions(st, p.name)));

  const commit = () => {
    if (!selected) return;
    sfx("play");
    onResolve(crisis.id, selected);
    setReviewing(crisis.id);
    setSelected(null);
  };

  return (
    <div className="fixed inset-0 z-40 overflow-y-auto bg-background/90 backdrop-blur-sm animate-fade-in">
      <div className="danger-edge animate-crit-edge pointer-events-none fixed inset-0" />
      <div className="relative mx-auto flex min-h-screen max-w-6xl flex-col px-5 pb-6 pt-20">
        {/* Header */}
        <header className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="hud-medallion grid h-11 w-11 place-items-center text-fall">
              <AlertTriangle className="h-5 w-5" />
            </span>
            <div>
              <div className="hud-label text-[0.75rem] text-fall">
                {world.crisisRoomName} · {ch.day}
              </div>
              <div className="flex items-center gap-2 font-mono text-[0.75rem] uppercase tracking-wide text-muted-foreground">
                <Clock className="h-3 w-3" /> {crisis.timeLabel}
                <span
                  className={cn(
                    "rounded border px-1.5 py-px",
                    crisis.severity === "CRITICAL"
                      ? "border-fall/50 text-fall"
                      : "border-amber-300/50 text-amber-300",
                  )}
                >
                  {crisis.severity.toLowerCase()}
                </span>
              </div>
            </div>
          </div>
          {crises.length > 1 && (
            <div
              className="flex items-center gap-2"
              aria-label={`Decision ${idx + 1} of ${crises.length}`}
            >
              {crises.map((c, i) => (
                <span
                  key={c.id}
                  className={cn(
                    "flex items-center gap-1.5 rounded-full border px-3 py-1 font-mono text-[0.72rem] uppercase tracking-wide",
                    c.id === crisis.id
                      ? "border-gold text-gold"
                      : s.crisisChoices[c.id]
                        ? "border-rise/40 text-rise"
                        : "border-white/15 text-muted-foreground",
                  )}
                >
                  {s.crisisChoices[c.id] ? <Check className="h-3 w-3" /> : i + 1}
                  <span className="hidden sm:inline">Decision {i + 1}</span>
                </span>
              ))}
            </div>
          )}
        </header>

        {/* Brief */}
        <section className="mt-6">
          <h1 className="font-display text-4xl leading-tight text-ivory sm:text-5xl">
            {crisis.title}
          </h1>
          <p className="mt-3 max-w-3xl text-[1.02rem] leading-relaxed text-ivory/85">
            <Glossed text={crisis.summary} />
          </p>
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <span className="eyebrow">Who this touches</span>
            {people.map((p) => (
              <span
                key={p.id}
                className="flex items-center gap-2 rounded-full border border-white/10 bg-black/30 py-0.5 pl-0.5 pr-3"
              >
                <Avatar c={p} size={26} />
                <span className="text-[0.86rem] text-ivory/85">{p.name}</span>
                <span className="font-mono text-[0.7rem] uppercase text-muted-foreground">
                  {s.chars[p.id]?.mood}
                </span>
              </span>
            ))}
            {others.map((o) => (
              <span
                key={o}
                className="rounded-full border border-white/10 px-3 py-1 text-[0.84rem] text-muted-foreground"
              >
                {o}
              </span>
            ))}
          </div>
          <GoalBanner className="mt-4 opacity-80" />
        </section>

        {/* Options */}
        <Ornament className="mt-7">{chosen ? "Your call" : "Choose your response"}</Ornament>
        <div
          className={cn(
            "mt-4 grid gap-4",
            crisis.options.length === 4 ? "md:grid-cols-2 xl:grid-cols-4" : "md:grid-cols-3",
          )}
        >
          {crisis.options.map((o, i) => {
            const isChosen = chosen === o.id;
            const isSelected = selected === o.id;
            const dim = (chosen && !isChosen) || (selected && !isSelected);
            return (
              <button
                key={o.id}
                type="button"
                disabled={Boolean(chosen)}
                onMouseEnter={() => !chosen && sfx("hover")}
                onClick={() => {
                  sfx("click");
                  setSelected(isSelected ? null : o.id);
                }}
                aria-pressed={isSelected}
                className={cn(
                  "game-card animate-deal-in flex flex-col p-5 text-left",
                  (isSelected || isChosen) && "!-translate-y-2 ring-1 ring-gold",
                  dim && "brightness-[0.45] saturate-50",
                  chosen && "cursor-default",
                )}
                style={{ animationDelay: `${i * 0.08}s` }}
              >
                <div className="flex items-center justify-between">
                  {o.by && world.characters.find((c) => c.id === o.by) ? (
                    <span className="flex items-center gap-2">
                      <Avatar c={world.characters.find((c) => c.id === o.by)} size={36} />
                      <span className="text-left">
                        <span className="block text-[0.88rem] font-semibold text-ivory">
                          {world.characters.find((c) => c.id === o.by)!.name}
                        </span>
                        <span className="block font-mono text-[0.7rem] uppercase tracking-wide text-muted-foreground">
                          proposes
                        </span>
                      </span>
                    </span>
                  ) : (
                    <span className="flex items-center gap-2">
                      <span
                        className={cn(
                          "hud-medallion grid h-9 w-9 place-items-center",
                          isSelected || isChosen ? "text-gold" : "text-ivory/80",
                        )}
                      >
                        <Compass className="h-4 w-4" />
                      </span>
                      <span className="font-mono text-[0.7rem] uppercase tracking-wide text-muted-foreground">
                        Your own call
                      </span>
                    </span>
                  )}
                  {isChosen && (
                    <span className="flex items-center gap-1 font-mono text-[0.72rem] uppercase tracking-wide text-gold">
                      <Check className="h-3 w-3" /> Committed
                    </span>
                  )}
                  {isSelected && !chosen && (
                    <span className="font-mono text-[0.72rem] uppercase tracking-wide text-gold">
                      Selected
                    </span>
                  )}
                </div>
                <h3 className="mt-3 font-display text-xl leading-snug text-ivory">
                  {cleanLabel(o.label)}
                </h3>
                <p className="mt-2 text-[0.82rem] leading-relaxed text-ivory/75">
                  <Glossed text={o.description} inert />
                </p>
                <div className="mt-auto pt-4">
                  <div className="rounded-lg border border-white/10 bg-black/30 p-3">
                    <div className="eyebrow mb-1 flex items-center gap-1.5">
                      <Scale className="h-3 w-3" /> Trade-off
                    </div>
                    <p className="text-[0.86rem] leading-snug text-muted-foreground">
                      <Glossed text={o.tradeoffs} inert />
                    </p>
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        {/* Commit bar / outcome */}
        {!chosen ? (
          <div className="sticky bottom-4 mt-6 flex justify-center">
            <div className="hud-panel flex w-full max-w-2xl items-center justify-between gap-4 rounded-full px-5 py-3">
              <span className="min-w-0 truncate text-sm text-ivory/80">
                {selected
                  ? `Commit to: ${cleanLabel(crisis.options.find((o) => o.id === selected)!.label)}`
                  : "Back one of these. You can change your mind until you commit."}
              </span>
              <HudButton
                sound={null}
                disabled={!selected}
                onClick={commit}
                className="flex shrink-0 items-center gap-2 rounded-full border border-gold bg-gold/90 px-5 py-2 text-background hover:bg-gold disabled:border-white/10 disabled:bg-transparent disabled:text-muted-foreground"
              >
                <span className="hud-label text-xs font-semibold">Commit decision</span>
                <ArrowRight className="h-4 w-4" />
              </HudButton>
            </div>
          </div>
        ) : (
          outcome && (
            <section
              ref={outcomeRef}
              className="hud-panel animate-rise-in mt-6 grid gap-5 rounded-2xl p-6 md:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]"
            >
              <div>
                <div className="eyebrow text-gold-soft">What happened</div>
                <p className="mt-2 font-display text-2xl leading-snug text-ivory">
                  <Glossed text={outcome.summary} />
                </p>
                <div className="mt-4 flex items-start gap-2 text-[0.85rem] text-ivory/80">
                  <MessageCircle className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
                  {outcome.stakeholderReaction}
                </div>
              </div>
              <div className="space-y-4">
                <div>
                  <div className="eyebrow mb-2">Impact on your vitals</div>
                  {applied && Object.keys(applied).length ? (
                    <DeltaChips effects={applied} />
                  ) : (
                    <span className="text-[0.86rem] text-muted-foreground">
                      No immediate change.
                    </span>
                  )}
                  <p className="mt-2 text-[0.8rem] text-muted-foreground">
                    Some consequences don't show up today.
                  </p>
                </div>
                <div className="rounded-lg border border-gold/30 bg-gold/5 p-3">
                  <div className="eyebrow mb-1 flex items-center gap-1.5 text-gold-soft">
                    <Lightbulb className="h-3 w-3" /> Leadership insight
                  </div>
                  <p className="text-[0.82rem] leading-snug text-ivory/90">
                    {outcome.leadershipLesson}
                  </p>
                </div>
                <HudButton
                  sound="open"
                  onClick={() => {
                    if (allDone) onExit();
                    else setReviewing(null);
                  }}
                  className="flex w-full items-center justify-center gap-2 rounded-full border border-gold bg-gold/90 px-5 py-3 text-background hover:bg-gold"
                >
                  <span className="hud-label text-sm font-semibold">
                    {allDone
                      ? nextMilestone
                        ? `Close ${ch.day.split(" · ")[0]} → ${nextMilestone}`
                        : "Final outcome"
                      : "Next decision"}
                  </span>
                  <ArrowRight className="h-4 w-4" />
                </HudButton>
              </div>
            </section>
          )
        )}
      </div>
    </div>
  );
}

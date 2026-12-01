import { ArrowRight, Check, Lock, UserRound } from "lucide-react";
import { useState } from "react";

import { ContourField } from "@/components/summit/ContourField";
import { cn } from "@/lib/utils";

import { GoalBanner } from "./Cinematics";
import { CrewLobby, type Seat } from "./Crew";
import { Avatar, HudButton, Ornament, useWorld } from "./meta";

/**
 * Before the first chapter: choose who you are (where the world offers characters)
 * and the one capability you want to practise. The coach tracks it all session.
 */
export function SetupScreen({
  crewMode,
  onDone,
}: {
  crewMode?: boolean;
  onDone: (choice: { leader?: string; crew?: Seat[] }) => void;
}) {
  const w = useWorld();
  const leaders = w.leaderOptions ?? [];
  const [leader, setLeader] = useState<string | null>(leaders.length ? null : "none");
  const [crew, setCrew] = useState<Seat[]>([]);
  const ready = Boolean(leader) && (!crewMode || crew.length >= 2);

  return (
    <div className="relative min-h-screen w-full overflow-x-hidden bg-background">
      <ContourField />
      <div className="relative z-10 mx-auto max-w-6xl px-6 pb-16 pt-20">
        <div className="hud-label text-[0.8rem] text-gold-soft">
          {w.kind} · {w.title} · Mission setup
        </div>
        <h1 className="mt-2 font-display text-5xl text-ivory">
          {leaders.length ? `Take the ${w.leaderTitle}'s seat` : "Before you begin"}
        </h1>
        <GoalBanner className="hud-panel mt-5 w-fit rounded-full px-4 py-2" />

        {leaders.length > 0 && (
          <section className="mt-10">
            <Ornament>Choose who you are</Ornament>
            <p className="mx-auto mt-3 max-w-2xl text-center text-sm text-muted-foreground">
              Every {w.leaderTitle.toLowerCase()} has the same authority. What changes is how the{" "}
              {w.teamLabel.replace("Your ", "")} reacts to you at the start — and what that trains.
            </p>
            <div className="mt-6 grid gap-4 md:grid-cols-3">
              {leaders.map((o, i) => {
                const on = leader === o.id;
                return (
                  <HudButton
                    key={o.id}
                    onClick={() => setLeader(o.id)}
                    aria-pressed={on}
                    className={cn(
                      "game-card animate-deal-in flex flex-col p-5 text-left",
                      on && "!-translate-y-2 ring-1 ring-gold",
                      leader && !on && "brightness-[0.6]",
                    )}
                    style={{ animationDelay: `${i * 0.08}s` }}
                  >
                    <div className="flex items-center justify-between">
                      <span
                        className={cn(
                          "hud-medallion grid h-12 w-12 place-items-center",
                          on ? "text-gold" : "text-ivory/70",
                        )}
                      >
                        <UserRound className="h-5 w-5" />
                      </span>
                      {on && (
                        <span className="flex items-center gap-1 font-mono text-[0.72rem] uppercase tracking-wide text-gold">
                          <Check className="h-3 w-3" /> Selected
                        </span>
                      )}
                    </div>
                    <h3 className="mt-4 font-display text-2xl leading-tight text-ivory">
                      {o.name}
                    </h3>
                    <p className="mt-1 text-[0.8rem] text-muted-foreground">{o.tagline}</p>
                    <div className="mt-4 rounded-lg border border-white/10 bg-black/30 p-3">
                      <div className="eyebrow mb-1">Starting credibility</div>
                      <p className="text-[0.8rem] leading-snug text-ivory/85">{o.trait}</p>
                    </div>
                    <p className="mt-3 text-[0.88rem] leading-snug text-gold-soft">
                      <span className="hud-label mr-1 text-[0.7rem]">Trains</span> {o.trains}
                    </p>
                  </HudButton>
                );
              })}
            </div>

            <div className="mt-8">
              <div className="eyebrow mb-3 text-center">
                {w.teamLabel} — each holds something the others don't
              </div>
              <div className="flex flex-wrap justify-center gap-3">
                {w.characters.map((c) => (
                  <div
                    key={c.id}
                    className="hud-panel flex items-center gap-3 rounded-full py-1.5 pl-1.5 pr-4"
                  >
                    <Avatar c={c} size={36} />
                    <div>
                      <div className="text-[0.82rem] font-semibold text-ivory">{c.name}</div>
                      <div className="font-mono text-[0.72rem] uppercase tracking-wide text-muted-foreground">
                        {c.role}
                      </div>
                    </div>
                    <Lock
                      className="ml-1 h-3 w-3 text-muted-foreground"
                      aria-label="Holds private information"
                    />
                  </div>
                ))}
              </div>
            </div>
          </section>
        )}

        {crewMode && <CrewLobby value={crew} onChange={setCrew} />}

        <div className="sticky bottom-4 mt-10 flex justify-center">
          <div className="hud-panel flex w-full max-w-2xl items-center justify-between gap-4 rounded-full px-5 py-3">
            <span className="min-w-0 truncate text-sm text-ivory/80">
              {crewMode && crew.length < 2
                ? "Add at least two players and give each a seat."
                : !ready
                  ? "Choose who you'll be. You'll practise all eight leadership capabilities across the week."
                  : `${leaders.find((l) => l.id === leader)?.name ?? "Ready"} · all eight capabilities, two per day`}
            </span>
            <HudButton
              sound="open"
              disabled={!ready}
              onClick={() =>
                onDone({
                  leader: leader === "none" ? undefined : (leader ?? undefined),
                  crew: crewMode ? crew : undefined,
                })
              }
              className="flex shrink-0 items-center gap-2 rounded-full border border-gold bg-gold/90 px-5 py-2 text-background hover:bg-gold disabled:border-white/10 disabled:bg-transparent disabled:text-muted-foreground"
            >
              <span className="hud-label text-xs font-semibold">
                {leaders.length ? "Take command" : "Begin"}
              </span>
              <ArrowRight className="h-4 w-4" />
            </HudButton>
          </div>
        </div>
      </div>
    </div>
  );
}

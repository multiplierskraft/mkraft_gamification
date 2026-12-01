import { ArrowRight } from "lucide-react";
import { useState } from "react";

import { ContourField } from "@/components/summit/ContourField";
import { fingerprint } from "@/engine/summit/engine";
import type { Capability, GameState } from "@/engine/summit/types";
import { CAPABILITIES, CAPABILITY_GUIDE, CORE_CAPABILITIES } from "@/engine/summit/world";
import { cn } from "@/lib/utils";

import { HudButton } from "./meta";

// Self-rating covers the eight skills the mission worlds observe, not the Mycelia ones.
const ALL = CORE_CAPABILITIES;
const LEVEL_N = { Strong: 4, Solid: 3, Developing: 2, Emerging: 1, "Not observed": 0 } as const;

/** Before day one: how do you rate yourself? Compared with the evidence at the debrief. */
export function BaselineScreen({
  onDone,
}: {
  onDone: (ratings: Partial<Record<Capability, number>>) => void;
}) {
  const [ratings, setRatings] = useState<Partial<Record<Capability, number>>>({});
  const done = ALL.filter((c) => ratings[c]).length;
  return (
    <div className="relative min-h-screen w-full overflow-x-hidden bg-background">
      <ContourField />
      <div className="relative z-10 mx-auto max-w-3xl px-6 pb-16 pt-20">
        <div className="eyebrow text-gold">Before you start</div>
        <h1 className="mt-2 font-display text-5xl leading-tight text-ivory">
          How would you rate yourself today?
        </h1>
        <p className="mt-2 max-w-2xl text-[0.98rem] leading-relaxed text-ivory/80">
          Tap one number per line. It isn't scored. At the end you'll see it next to what you
          actually did.
        </p>
        <div className="mt-4 grid grid-cols-5 gap-1.5 rounded-xl border border-gold/30 bg-gold/5 p-3 text-center text-[0.8rem] leading-snug">
          {[
            ["1", "I rarely do this"],
            ["2", "Now and then"],
            ["3", "About half the time"],
            ["4", "Usually"],
            ["5", "Reliably, even under pressure"],
          ].map(([n, label]) => (
            <div key={n}>
              <div className="font-mono text-base font-semibold text-gold">{n}</div>
              <div className="text-ivory/80">{label}</div>
            </div>
          ))}
          <div className="col-span-5 mt-1 text-[0.78rem] text-muted-foreground">
            1 is the lowest, 5 is the highest. Be honest: a low number today is the point of
            practising.
          </div>
        </div>

        <div className="mt-6 space-y-2">
          {ALL.map((cap) => (
            <div
              key={cap}
              className="hud-panel flex flex-wrap items-center justify-between gap-3 rounded-xl px-4 py-3"
            >
              <div className="min-w-0 flex-1">
                <div className="text-[1rem] font-semibold text-ivory">
                  {CAPABILITIES[cap].label}
                </div>
                <div className="text-[0.86rem] leading-snug text-muted-foreground">
                  {CAPABILITIES[cap].blurb}
                </div>
              </div>
              <div className="flex gap-1.5" role="radiogroup" aria-label={CAPABILITIES[cap].label}>
                {[1, 2, 3, 4, 5].map((n) => (
                  <button
                    key={n}
                    type="button"
                    role="radio"
                    aria-checked={ratings[cap] === n}
                    aria-label={`${n} out of 5`}
                    data-baseline={n}
                    onClick={() => setRatings((r) => ({ ...r, [cap]: n }))}
                    className={cn(
                      "h-10 w-10 rounded-full border text-[0.95rem] font-semibold transition-colors",
                      ratings[cap] === n
                        ? "border-gold bg-gold text-background"
                        : "border-white/20 text-ivory/80 hover:border-gold/60",
                    )}
                  >
                    {n}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>

        <div className="mt-6 flex flex-wrap items-center gap-4">
          <HudButton
            sound="open"
            disabled={done < ALL.length}
            onClick={() => onDone(ratings)}
            className="flex items-center gap-3 rounded-full border border-gold bg-gold/90 px-6 py-3 text-background hover:bg-gold disabled:border-white/15 disabled:bg-white/10 disabled:text-muted-foreground"
          >
            <span className="hud-label text-sm font-semibold">Begin Day 1</span>
            <ArrowRight className="h-4 w-4" />
          </HudButton>
          <span className="text-[0.86rem] text-muted-foreground">
            {done} of {ALL.length} rated
          </span>
        </div>
      </div>
    </div>
  );
}

/** Debrief: how you rated yourself before, against what the week's evidence showed. */
export function BaselineCompare({ s }: { s: GameState }) {
  const rows = fingerprint(s);
  const base = s.baseline ?? {};
  const rated = Object.keys(base).length > 0;
  return (
    <div>
      <p className="text-[0.86rem] leading-snug text-muted-foreground">
        {rated
          ? "Your own rating before Day 1, next to the level your decisions showed. The gaps are the most useful part."
          : "The level your decisions showed for each capability, and what the next level looks like."}
      </p>
      <ul className="mt-3 space-y-2.5">
        {rows.map((r) => {
          const lvl = LEVEL_N[r.level];
          const self = base[r.cap];
          const guide = CAPABILITY_GUIDE[r.cap];
          // Self is on a 1–5 scale and evidence on 1–4, so compare in broad bands.
          const gap =
            !self || !lvl
              ? null
              : self >= 4 && lvl <= 2
                ? { label: "Blind spot", cls: "border-fall/50 text-fall" }
                : self <= 2 && lvl >= 3
                  ? { label: "Hidden strength", cls: "border-rise/50 text-rise" }
                  : { label: "Matches", cls: "border-white/20 text-muted-foreground" };
          return (
            <li key={r.cap} className="rounded-lg border border-white/10 bg-black/20 p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[0.95rem] font-semibold text-ivory">{r.label}</span>
                {gap && (
                  <span className={cn("rounded border px-1.5 py-0.5 text-[0.76rem]", gap.cls)}>
                    {gap.label}
                  </span>
                )}
              </div>
              <div className="mt-2 grid gap-1.5">
                {rated && <Bar label="You said" n={self ?? 0} of={5} tone="bg-white/50" />}
                <Bar label="You showed" n={lvl} of={4} tone="bg-gold" />
              </div>
              <p className="mt-2 text-[0.86rem] leading-snug text-ivory/85">
                {lvl ? guide.levels[lvl - 1] : "This week didn't test it enough to say."}
              </p>
              {lvl > 0 && lvl < 4 && (
                <p className="mt-0.5 text-[0.84rem] leading-snug text-muted-foreground">
                  Next level: {(guide.levels as string[])[lvl]}
                </p>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function Bar({ label, n, of, tone }: { label: string; n: number; of: number; tone: string }) {
  return (
    <div className="flex items-center gap-2">
      <span className="w-[5.5rem] shrink-0 text-[0.8rem] text-muted-foreground">{label}</span>
      <span className="flex flex-1 gap-1">
        {Array.from({ length: of }).map((_, i) => (
          <span key={i} className={cn("h-2 flex-1 rounded-full", i < n ? tone : "bg-white/10")} />
        ))}
      </span>
      <span className="hud-num w-8 shrink-0 text-right text-[0.8rem] text-ivory/80">
        {n ? `${n}/${of}` : "–"}
      </span>
    </div>
  );
}

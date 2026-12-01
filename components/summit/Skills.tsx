import { Check, Sparkles } from "lucide-react";

import { capabilityEvidence, chapterOf, fingerprint } from "@/engine/summit/engine";
import type { Capability, Chapter, GameState } from "@/engine/summit/types";
import { CAPABILITIES, CAPABILITY_GUIDE, CORE_CAPABILITIES } from "@/engine/summit/world";
import { cn } from "@/lib/utils";

import { useWorld } from "./meta";

/** The eight skills the mission worlds train; the Mycelia ones are not part of the week. */
const ALL = CORE_CAPABILITIES;

const trendMark = (net: number) => (net > 0 ? "▲" : net < 0 ? "▼" : "—");
const trendTone = (net: number) =>
  net > 0 ? "text-rise" : net < 0 ? "text-fall" : "text-muted-foreground";

/** HUD: today's two capabilities and how you're showing them so far. */
export function TodayFocus({ s }: { s: GameState }) {
  const ch = chapterOf(s);
  return (
    <div className="mt-2.5 rounded-md border border-gold/30 bg-gold/5 px-2 py-1.5">
      <div className="hud-label text-[0.68rem] text-gold-soft">Today you're practising</div>
      {ch.focus.map((cap) => {
        const e = capabilityEvidence(s, cap, ch.index);
        return (
          <div key={cap} className="mt-1 flex items-center justify-between gap-2 text-[0.82rem]">
            <span className="text-ivory/90">{CAPABILITIES[cap].label}</span>
            <span
              className={cn("font-mono text-[0.72rem]", trendTone(e.net))}
              title="Moments today that showed this capability"
            >
              {e.count} moment{e.count === 1 ? "" : "s"} {trendMark(e.net)}
            </span>
          </div>
        );
      })}
    </div>
  );
}

/** Day intro: the two capabilities today is built to exercise. */
export function FocusChips({ chapter }: { chapter: Chapter }) {
  return (
    <div className="animate-rise-in mt-6" style={{ animationDelay: "0.45s" }}>
      <div className="eyebrow mb-2 flex items-center gap-1.5 text-gold-soft">
        <Sparkles className="h-3 w-3" /> Today you'll practise
      </div>
      <div className="grid gap-2 sm:grid-cols-2">
        {chapter.focus.map((cap, n) => (
          <div
            key={cap}
            className="hud-panel animate-pop rounded-lg p-3"
            style={{ animationDelay: `${0.6 + n * 0.15}s` }}
          >
            <div className="hud-label text-[0.68rem] text-muted-foreground">
              {CAPABILITIES[cap].family}
            </div>
            <div className="font-display text-lg leading-tight text-ivory">
              {CAPABILITIES[cap].label}
            </div>
            <p className="mt-0.5 text-[0.84rem] leading-snug text-muted-foreground">
              {CAPABILITIES[cap].blurb}
            </p>
            <div className="mt-2 border-t border-white/10 pt-2">
              <div className="text-[0.78rem] font-semibold text-gold">
                Try this: {CAPABILITY_GUIDE[cap].model}
              </div>
              <ol className="mt-1 list-decimal space-y-0.5 pl-4 text-[0.82rem] leading-snug text-ivory/85">
                {CAPABILITY_GUIDE[cap].steps.map((step) => (
                  <li key={step}>{step}</li>
                ))}
              </ol>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/** End of day: what today showed about its two capabilities, and anything else observed. */
export function SkillsToday({ s }: { s: GameState }) {
  const ch = chapterOf(s);
  const others = ALL.filter((c) => !ch.focus.includes(c))
    .map((c) => ({ c, e: capabilityEvidence(s, c, ch.index) }))
    .filter((x) => x.e.count > 0);
  return (
    <div className="mt-5 space-y-2">
      <div className="eyebrow text-gold-soft">Skills practised today</div>
      {ch.focus.map((cap) => {
        const e = capabilityEvidence(s, cap, ch.index);
        const best = [...e.items].sort((a, b) => Math.abs(b.weight) - Math.abs(a.weight))[0];
        return (
          <div key={cap} className="rounded-lg border border-white/10 bg-black/25 p-3">
            <div className="flex items-center justify-between">
              <span className="text-sm font-semibold text-ivory">{CAPABILITIES[cap].label}</span>
              <span className={cn("font-mono text-[0.75rem]", trendTone(e.net))}>
                {e.count} moment{e.count === 1 ? "" : "s"} {trendMark(e.net)}
              </span>
            </div>
            <p className="mt-1 text-[0.86rem] text-muted-foreground">
              {best
                ? `${best.weight > 0 ? "▲" : "▼"} ${best.note}`
                : "No decision today tested this directly — you'll meet it again."}
            </p>
          </div>
        );
      })}
      {others.length > 0 && (
        <p className="text-[0.84rem] text-muted-foreground">
          Also showed:{" "}
          {others.map((x, n) => (
            <span key={x.c} className={trendTone(x.e.net)}>
              {CAPABILITIES[x.c].label} {trendMark(x.e.net)}
              {n < others.length - 1 ? " · " : ""}
            </span>
          ))}
        </p>
      )}
    </div>
  );
}

/** Briefing: which day trains which capability — all eight across the week. */
export function JourneyPlan() {
  const w = useWorld();
  const covered = new Set(w.chapters.flatMap((c) => c.focus));
  return (
    <div>
      <div className="grid grid-cols-5 gap-3">
        {w.chapters.map((c, n) => (
          <div
            key={c.index}
            className="animate-rise-in flex flex-col gap-2"
            style={{ animationDelay: `${0.4 + n * 0.2}s` }}
          >
            <div className="text-center">
              <div className="font-mono text-[0.72rem] uppercase tracking-wide text-muted-foreground">
                {c.day.split(" · ")[0]}
              </div>
              <div className="font-display text-base leading-tight text-ivory">{c.title}</div>
            </div>
            {c.focus.map((cap, k) => (
              <span
                key={cap}
                className="hud-panel animate-pop rounded-lg px-2 py-2 text-center text-[0.84rem] leading-tight text-ivory"
                style={{ animationDelay: `${0.7 + n * 0.2 + k * 0.1}s` }}
              >
                {CAPABILITIES[cap].label}
              </span>
            ))}
          </div>
        ))}
      </div>
      <div
        className="animate-fade-in mt-5 flex flex-wrap items-center justify-center gap-x-4 gap-y-1"
        style={{ animationDelay: "1.9s" }}
      >
        {ALL.map((cap) => (
          <span key={cap} className="flex items-center gap-1 text-[0.84rem] text-muted-foreground">
            <Check className={cn("h-3 w-3", covered.has(cap) ? "text-rise" : "text-white/20")} />
            {CAPABILITIES[cap].label}
          </span>
        ))}
      </div>
    </div>
  );
}

/** Debrief: every capability across every day — where it grew and where it slipped. */
export function JourneyMatrix({ s }: { s: GameState }) {
  const w = useWorld();
  const rows = fingerprint(s);
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[520px] border-separate border-spacing-y-1 text-[0.86rem]">
        <thead>
          <tr>
            <th className="text-left font-normal text-muted-foreground" />
            {w.chapters.map((c) => (
              <th
                key={c.index}
                className="px-1 text-center font-mono text-[0.7rem] font-normal uppercase tracking-wide text-muted-foreground"
              >
                {c.day.split(" · ")[0]}
              </th>
            ))}
            <th className="pl-2 text-right font-mono text-[0.7rem] font-normal uppercase tracking-wide text-muted-foreground">
              Week
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.cap}>
              <td className="pr-2 text-ivory">{r.label}</td>
              {w.chapters.map((c) => {
                const e = capabilityEvidence(s, r.cap, c.index);
                const focus = c.focus.includes(r.cap);
                const size = Math.min(18, 6 + e.count * 4);
                return (
                  <td key={c.index} className="px-1 text-center">
                    <span
                      className={cn(
                        "mx-auto grid h-7 w-7 place-items-center rounded-md",
                        focus && "ring-1 ring-gold/60",
                      )}
                      title={`${c.day}: ${e.count} moment(s)${focus ? " · focus day" : ""}`}
                    >
                      {e.count > 0 ? (
                        <span
                          className="rounded-full"
                          style={{
                            width: size,
                            height: size,
                            background:
                              e.net > 0 ? "var(--rise)" : e.net < 0 ? "var(--danger)" : "#e0a84a",
                            opacity: 0.85,
                          }}
                        />
                      ) : (
                        <span className="h-1 w-1 rounded-full bg-white/15" />
                      )}
                    </span>
                  </td>
                );
              })}
              <td
                className={cn(
                  "whitespace-nowrap pl-2 text-right text-[0.78rem] font-semibold",
                  r.level === "Strong"
                    ? "text-rise"
                    : r.level === "Solid"
                      ? "text-gold-soft"
                      : r.level === "Not observed"
                        ? "text-muted-foreground"
                        : "text-amber-300",
                )}
              >
                {r.level}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-2 text-[0.8rem] text-muted-foreground">
        Gold outline = the day built to practise it. Dot size = how many moments; green grew it, red
        cost it.
      </p>
    </div>
  );
}

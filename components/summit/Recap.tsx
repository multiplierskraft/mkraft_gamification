import { History, MapPin, Zap } from "lucide-react";

import { chapterOf, fmtClock } from "@/engine/summit/engine";
import type { GameState, LogEntry } from "@/engine/summit/types";
import { cn } from "@/lib/utils";

import { useWorld } from "./meta";

const cleanLabel = (l: string) => l.replace(/^Option [A-D]:\s*/, "");
const firstSentence = (t: string) => t.split(/(?<=[.!?”])\s/)[0];

const TONE_DOT: Record<LogEntry["tone"], string> = {
  good: "bg-rise",
  bad: "bg-fall",
  warn: "bg-amber-300",
  neutral: "bg-white/40",
};

/**
 * "Where we are" before every scene: the place and time, what you did last, and what has
 * happened since. The player shouldn't have to hold the story in their head.
 */
export function WhereWeAre({ s }: { s: GameState }) {
  const w = useWorld();
  const ch = chapterOf(s);
  const today = s.log.filter((l) => l.chapter === s.chapter);
  const lastIdx = today.findIndex((l) => l.kind === "decision");
  const last = lastIdx >= 0 ? today[lastIdx] : null;
  // Newest first: everything logged after the last decision, minus bookkeeping.
  const since = (last ? today.slice(0, lastIdx) : [])
    .filter((l) => l.kind === "event" || l.kind === "consequence")
    .slice(0, 2);

  // First scene of a day: remind the player what they decided in yesterday's crisis.
  const prev = s.chapter > 0 ? w.chapters[s.chapter - 1] : null;
  const yesterday =
    !last && prev
      ? prev.crises
          .map((id) => {
            const opt = s.crisisChoices[id];
            const c = w.crises.find((x) => x.id === id);
            const o = c?.options.find((x) => x.id === opt);
            return o ? cleanLabel(o.label) : null;
          })
          .filter((x): x is string => Boolean(x))
      : [];

  return (
    <div className="hud-panel mx-auto mb-2 w-full max-w-2xl rounded-xl px-3 py-2 text-left text-[0.82rem] leading-snug">
      <div className="flex items-start gap-2">
        <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-gold" aria-hidden />
        <span className="text-ivory/90">
          <span className="font-semibold text-ivory">{ch.day}</span> ·{" "}
          {!ch.day.includes(ch.title) && <>{ch.title} · </>}
          <span className="hud-num">{fmtClock(s.clock)}</span>
          <span className="text-muted-foreground"> (day ends {fmtClock(ch.deadlineClock)})</span>
        </span>
      </div>
      {last ? (
        <div className="mt-1 flex items-start gap-2">
          <History className="mt-0.5 h-3.5 w-3.5 shrink-0 text-gold-soft" aria-hidden />
          <span className="text-ivory/80">
            <span className="text-muted-foreground">Last scene you chose </span>
            <span className="font-semibold text-ivory">{last.title}</span>
            <span className="text-muted-foreground"> → </span>
            {firstSentence(last.detail)}
          </span>
        </div>
      ) : yesterday.length ? (
        <div className="mt-1 flex items-start gap-2">
          <History className="mt-0.5 h-3.5 w-3.5 shrink-0 text-gold-soft" aria-hidden />
          <span className="text-ivory/80">
            <span className="text-muted-foreground">
              Yesterday in the {w.crisisRoomName}, you chose{" "}
            </span>
            <span className="font-semibold text-ivory">{yesterday.join(" and ")}</span>.
          </span>
        </div>
      ) : null}
      {since.length > 0 && (
        <div className="mt-1 flex items-start gap-2">
          <Zap className="mt-0.5 h-3.5 w-3.5 shrink-0 text-sky-200" aria-hidden />
          <span className="flex flex-col gap-0.5 text-ivory/80">
            <span className="text-muted-foreground">Since then</span>
            {since.map((l) => (
              <span key={l.id} className="flex items-start gap-1.5">
                <span
                  className={cn("mt-[0.45em] h-1.5 w-1.5 shrink-0 rounded-full", TONE_DOT[l.tone])}
                />
                <span>
                  <span className="font-semibold text-ivory">{l.title}.</span>{" "}
                  {firstSentence(l.detail)}
                </span>
              </span>
            ))}
          </span>
        </div>
      )}
    </div>
  );
}

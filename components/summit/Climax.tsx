import { ArrowRight, Link2, Timer } from "lucide-react";
import { useEffect, useState } from "react";

import { sfx } from "@/components/summit/sound";
import type { GameState } from "@/engine/summit/types";
import { cn } from "@/lib/utils";

import { Glossed } from "./Glossed";
import { DeltaChips, HudButton, useWorld } from "./meta";
import { WorldScene } from "./WorldScene";

/**
 * The final sequence: a few calls against the clock. There's no time to consult anyone,
 * so each one goes the way the week has set it up to go.
 */
export function ClimaxScreen({
  s,
  onCall,
  onDone,
}: {
  s: GameState;
  onCall: (optionId: string | null) => void;
  onDone: () => void;
}) {
  const w = useWorld();
  const cx = w.climax!;
  const calls = s.climaxCalls ?? [];
  const [started, setStarted] = useState(calls.length > 0);
  // The index of the beat whose result is on screen; null while a call is being made.
  const [showing, setShowing] = useState<number | null>(null);
  const idx = showing ?? calls.length;
  const beat = cx.beats[Math.min(idx, cx.beats.length - 1)];
  const result = showing !== null ? calls[showing] : undefined;
  const live = started && showing === null && calls.length < cx.beats.length;
  const [left, setLeft] = useState(beat.seconds);

  useEffect(() => {
    if (!live) return;
    setLeft(beat.seconds);
    const t0 = Date.now();
    const id = setInterval(() => {
      const remain = beat.seconds - (Date.now() - t0) / 1000;
      setLeft(Math.max(0, remain));
      if (remain <= 0) {
        clearInterval(id);
        sfx("deny");
        setShowing(calls.length);
        onCall(null);
      }
    }, 100);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [live, beat.id]);

  const last = showing !== null && showing >= cx.beats.length - 1;
  const urgent = left <= 5;

  return (
    <div className="relative h-screen w-full overflow-hidden bg-background">
      <WorldScene
        level={s.camp}
        progress={0.6}
        pressure={0.85}
        cinematic
        showLabels={false}
        className="absolute inset-0 h-full w-full"
      />
      <div className="pointer-events-none absolute inset-0 bg-background/80" />
      {live && urgent && (
        <div className="danger-edge animate-crit-edge pointer-events-none absolute inset-0" />
      )}

      <div className="relative z-10 mx-auto flex h-full max-w-3xl flex-col justify-center overflow-y-auto px-6 pt-20 pb-8">
        <div className="eyebrow text-gold">
          {cx.title}
          {started && ` · Call ${Math.min(idx + 1, cx.beats.length)} of ${cx.beats.length}`}
        </div>

        {!started ? (
          <div className="animate-rise-in">
            <h1 className="mt-2 font-display text-6xl leading-none text-ivory">{cx.title}</h1>
            <p className="mt-4 max-w-2xl text-[1.05rem] leading-relaxed text-ivory/85">
              {cx.intro}
            </p>
            <p className="mt-3 flex items-center gap-2 text-[0.92rem] text-muted-foreground">
              <Timer className="h-4 w-4 text-gold" /> {cx.beats.length} timed calls. If the clock
              runs out, the team decides without you.
            </p>
            <HudButton
              sound="open"
              onClick={() => setStarted(true)}
              className="mt-7 flex w-fit items-center gap-3 rounded-full border border-gold bg-gold/90 px-7 py-3 text-background hover:bg-gold"
            >
              <span className="hud-label text-sm font-semibold">I'm ready</span>
              <ArrowRight className="h-4 w-4" />
            </HudButton>
          </div>
        ) : (
          <div key={beat.id + (result ? "-r" : "")} className="animate-rise-in">
            <h1 className="mt-2 font-display text-5xl leading-tight text-ivory">{beat.title}</h1>
            <p className="mt-3 text-[1.1rem] leading-relaxed text-ivory/90">
              <Glossed text={beat.text} />
            </p>

            {!result ? (
              <>
                <div className="mt-6 flex items-center gap-3" aria-live="off">
                  <span className={cn("hud-num w-14 text-3xl", urgent ? "text-fall" : "text-gold")}>
                    {Math.ceil(left)}s
                  </span>
                  <span className="h-2 flex-1 overflow-hidden rounded-full bg-white/10">
                    <span
                      className={cn("block h-full rounded-full", urgent ? "bg-fall" : "bg-gold")}
                      style={{ width: `${(left / beat.seconds) * 100}%` }}
                    />
                  </span>
                </div>
                <div className="mt-5 grid gap-3 sm:grid-cols-2">
                  {beat.options.map((o) => (
                    <HudButton
                      key={o.id}
                      data-climax={o.id}
                      onClick={() => {
                        setShowing(calls.length);
                        onCall(o.id);
                      }}
                      className="game-card p-5 text-left"
                    >
                      <span className="font-display text-2xl leading-tight text-ivory">
                        {o.label}
                      </span>
                    </HudButton>
                  ))}
                </div>
              </>
            ) : (
              <div className="mt-6">
                <div
                  className={cn(
                    "rounded-xl border p-4",
                    result.froze
                      ? "border-amber-300/40 bg-amber-300/5"
                      : "border-white/15 bg-black/30",
                  )}
                >
                  <div className="text-[0.84rem] font-semibold text-gold">
                    {result.froze ? "The clock ran out" : `You chose: ${result.label}`}
                  </div>
                  <p className="mt-1 text-[1.02rem] leading-relaxed text-ivory">{result.text}</p>
                  <div className="mt-2">
                    <DeltaChips effects={result.effects} />
                  </div>
                </div>
                <div
                  className={cn(
                    "mt-3 flex items-start gap-2 rounded-xl border p-4 text-[0.95rem] leading-snug",
                    result.strong ? "border-rise/40 bg-rise/10" : "border-fall/40 bg-fall/10",
                  )}
                >
                  <Link2 className="mt-0.5 h-4 w-4 shrink-0 text-gold" />
                  <span className="text-ivory">
                    <span className="font-semibold">Why it went this way. </span>
                    {result.because}
                  </span>
                </div>
                <HudButton
                  sound="open"
                  onClick={() => (last ? onDone() : setShowing(null))}
                  className="mt-6 flex w-fit items-center gap-3 rounded-full border border-gold bg-gold/90 px-7 py-3 text-background hover:bg-gold"
                >
                  <span className="hud-label text-sm font-semibold">
                    {last ? "See how it ends" : "Next call"}
                  </span>
                  <ArrowRight className="h-4 w-4" />
                </HudButton>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

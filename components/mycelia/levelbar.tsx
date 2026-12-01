import { AlertTriangle, FastForward, RotateCcw, Timer } from "lucide-react";
import { useContext, useEffect, useState, useSyncExternalStore } from "react";

import { T } from "@/engine/grove/tuning";
import { cn } from "@/lib/utils";

import { cue } from "./audio";
import { RestartLevelContext } from "./back";
import { GLOOM } from "./gloom";
import { C } from "./palette";
import { ConfirmDialog, panel, serif } from "./ui";

/**
 * The strip every level shares at the top of the screen: the level clock (the real time left,
 * whatever the level measures it in), and two ways out: start this level again, or move on
 * with what's unfinished.
 */

export const fmtClock = (ms: number) => {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};

export function LevelBar({
  level,
  left,
  what = "left",
  unfinished,
  onEnd,
}: {
  level: number;
  /** Time left on the level clock, ms; null in relaxed mode (no clock). */
  left: number | null;
  /** What runs out: "left", "until the rot reaches the pool"… */
  what?: string;
  /** What's still undone, for the "Move on" check. Empty: nothing is lost by moving on. */
  unfinished: string[];
  onEnd: () => void;
}) {
  const restart = useContext(RestartLevelContext);
  const [ask, setAsk] = useState<"restart" | "end" | null>(null);
  // The last minute: the clock turns red and pulses.
  const urgent = left !== null && left <= 60_000;
  const low = left !== null && left <= 180_000;
  const lostAt = useTimeJump(left);
  return (
    <div className="pointer-events-none absolute left-1/2 top-3 z-20 flex -translate-x-1/2 items-center gap-2">
      <div
        className={cn(
          panel,
          "pointer-events-auto relative flex items-center gap-2 rounded-full px-4 py-1.5 tabular-nums",
          urgent && "animate-pulse",
        )}
        style={{ color: urgent ? "#ffb3a8" : low ? C.amber : C.ivory, borderColor: urgent ? C.coral : undefined }}
        title={`Every level has ${Math.round(T.levelSeconds / 60)} minutes.`}
        role="timer"
        aria-label={left === null ? `Level ${level}: no time limit` : `Level ${level}: ${fmtClock(left)} ${what}`}
      >
        <Timer className="h-4 w-4" />
        <span className="text-[1.05rem] font-semibold" style={serif}>
          {left === null ? "Relaxed" : fmtClock(left)}
        </span>
        {left !== null && <span className="hidden text-[0.72rem] text-white/55 sm:inline">{what}</span>}
        {lostAt && (
          <span
            key={lostAt.key}
            className="animate-rise-in absolute -bottom-6 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-[rgba(90,30,25,0.92)] px-2 py-0.5 text-[0.72rem] font-semibold text-[#ffc9c0]"
          >
            −{fmtClock(lostAt.ms)}
          </span>
        )}
      </div>
      {restart && (
        <button
          type="button"
          onClick={() => setAsk("restart")}
          className="pointer-events-auto flex items-center gap-1.5 rounded-full border border-white/15 bg-[rgba(10,32,29,0.85)] px-3 py-1.5 text-[0.78rem] text-white/80 backdrop-blur-md hover:bg-white/10 hover:text-white"
        >
          <RotateCcw className="h-3.5 w-3.5" /> <span className="hidden md:inline">Restart level</span>
        </button>
      )}
      <button
        type="button"
        onClick={() => setAsk("end")}
        className="pointer-events-auto flex items-center gap-1.5 rounded-full border border-white/15 bg-[rgba(10,32,29,0.85)] px-3 py-1.5 text-[0.78rem] text-white/80 backdrop-blur-md hover:bg-white/10 hover:text-white"
      >
        <FastForward className="h-3.5 w-3.5" /> <span className="hidden md:inline">Move on</span>
      </button>
      {ask === "restart" && (
        <ConfirmDialog
          title="Start this level again?"
          text="Everything you've done in this level so far is undone, and its clock starts again. Your earlier levels are kept."
          yes="Yes, restart"
          no="No, keep playing"
          onYes={() => {
            setAsk(null);
            restart?.();
          }}
          onNo={() => setAsk(null)}
        />
      )}
      {ask === "end" && (
        <ConfirmDialog
          title="Move on to the results?"
          text={
            unfinished.length
              ? `Still unfinished: ${unfinished.join("; ")}. You can move on anyway: what's unfinished follows you into the next level as unfinished business, and you can still put it right there.`
              : "The level ends here and you'll see how it went."
          }
          yes="Yes, move on"
          no="No, keep playing"
          onYes={() => {
            setAsk(null);
            cue("click");
            onEnd();
          }}
          onNo={() => setAsk(null)}
        />
      )}
    </div>
  );
}

/** A sudden drop in time left (the rot jumped, the dark came closer): how much, for a moment. */
function useTimeJump(left: number | null) {
  const [prev, setPrev] = useState(left);
  const [lost, setLost] = useState<{ ms: number; key: number } | null>(null);
  if (left !== prev) {
    setPrev(left);
    // Ticks take 250 ms; anything well past that is a jump.
    if (left !== null && prev !== null && prev - left > 5_000) setLost({ ms: prev - left, key: left });
  }
  useEffect(() => {
    if (!lost) return;
    const t = setTimeout(() => setLost(null), 2600);
    return () => clearTimeout(t);
  }, [lost]);
  return lost;
}

// ── Three mistakes: a warning, and the chance to start again ────────────────

type Warn = { level: number; count: number; open: boolean; lines: string[] };
let warn: Warn = { level: 0, count: 0, open: false, lines: [] };
const listeners = new Set<() => void>();
const setWarn = (w: Partial<Warn>) => {
  warn = { ...warn, ...w };
  listeners.forEach((l) => l());
};
export const mistakeStore = {
  get: () => warn,
  subscribe: (l: () => void) => {
    listeners.add(l);
    return () => void listeners.delete(l);
  },
  reset: (level: number) => setWarn({ level, count: 0, open: false, lines: [] }),
  /** A poor choice: on the `T.mistakeWarnAt`th the warning opens (once per attempt). */
  bad(line?: string) {
    const count = warn.count + 1;
    const lines = line ? [...warn.lines, line].slice(-5) : warn.lines;
    setWarn({ count, lines, open: warn.open || (T.mistakeWarnAt > 0 && count === T.mistakeWarnAt) });
  },
  close: () => setWarn({ open: false }),
};

/** Over the level after the third poor choice: what went wrong, keep going or start again. */
export function MistakeWarning() {
  const w = useSyncExternalStore(mistakeStore.subscribe, mistakeStore.get, mistakeStore.get);
  const restart = useContext(RestartLevelContext);
  useEffect(() => {
    if (w.open) cue("hurt");
  }, [w.open]);
  if (!w.open || !w.level) return null;
  const creature = GLOOM[w.level]?.creature ?? "The Gloom";
  return (
    <ConfirmDialog
      title={`${w.count} poor choices`}
      text={`The forest is rotting where they landed, and ${creature.toLowerCase()} are gathering. ${
        w.lines.length ? `What went wrong: ${w.lines.join(" ")} ` : ""
      }You can keep going and make up for it with better choices, or start this level again from the beginning.`}
      yes="Restart the level"
      no="Keep going"
      onYes={() => {
        mistakeStore.close();
        restart?.();
      }}
      onNo={() => mistakeStore.close()}
    />
  );
}

/** A small warning sign for the HUD: how many poor choices so far this level. */
export function MistakeCount() {
  const w = useSyncExternalStore(mistakeStore.subscribe, mistakeStore.get, mistakeStore.get);
  if (!w.count) return null;
  return (
    <span className="flex items-center gap-1 text-[0.75rem]" style={{ color: w.count >= T.mistakeWarnAt ? C.coral : C.amber }}>
      <AlertTriangle className="h-3.5 w-3.5" /> {w.count} poor choice{w.count === 1 ? "" : "s"}
    </span>
  );
}

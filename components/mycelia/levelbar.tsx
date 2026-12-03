import { AlertTriangle, Timer } from "lucide-react";
import { useEffect, useState, useSyncExternalStore } from "react";

import { T } from "@/engine/grove/tuning";
import { cn } from "@/lib/utils";

import { cue } from "./audio";
import { devClock } from "./dev";
import { GLOOM, gloom } from "./gloom";
import { C } from "./palette";
import { Modal, Primary, panel, serif } from "./ui";

/**
 * The clock every level shares at the top of the screen: the real time left, whatever the level
 * measures it in. A level ends when it's done or when this runs out; players can't end it early
 * or start it again (only a facilitator can restart a level, from the admin screen).
 */

export const fmtClock = (ms: number) => {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};

export function LevelBar({
  level,
  left,
  what = "left",
}: {
  level: number;
  /** Time left on the level clock, ms; null in relaxed mode (no clock). */
  left: number | null;
  /** What runs out: "left", "until the rot reaches the pool"… */
  what?: string;
}) {
  // The last minute: the clock turns red and pulses.
  const urgent = left !== null && left <= 60_000;
  const low = left !== null && left <= Math.max(180_000, T.nudgeFromSeconds * 1000);
  const lostAt = useTimeJump(left);
  const nudge = useNudge(left);
  // For the dev level picker's "time left" buttons.
  devClock.left = left;
  return (
    <div className="pointer-events-none absolute left-1/2 top-3 z-20 flex -translate-x-1/2 items-center gap-2">
      <div
        key={nudge?.key}
        className={cn(
          panel,
          "pointer-events-auto relative flex items-center gap-2 rounded-full px-4 py-1.5 tabular-nums",
          nudge ? "animate-clock-nudge" : urgent && "animate-pulse",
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
        {nudge && !lostAt && (
          <span className="animate-rise-in absolute -bottom-6 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-[rgba(90,60,15,0.92)] px-2 py-0.5 text-[0.72rem] font-semibold text-[#ffe2a8]">
            {fmtClock(nudge.at)} {what}
          </span>
        )}
      </div>
    </div>
  );
}

/**
 * The clock ticking: once `T.nudgeFromSeconds` or less is left, a tick-tock and a wobble at that
 * mark and every `T.nudgeEverySeconds` after (5:00, 4:30, 4:00…). Returns the nudge to show, for
 * a moment. A clock that stands still (paused, relaxed) never nudges.
 */
function useNudge(left: number | null) {
  const every = Math.max(5, T.nudgeEverySeconds) * 1000;
  const on = left !== null && T.nudgeFromSeconds > 0 && left > 0 && left <= T.nudgeFromSeconds * 1000;
  // Which 30-second step the clock is in; a new step is a new nudge.
  const step = on ? Math.ceil(left / every) : null;
  const [prev, setPrev] = useState<number | null>(null);
  const [nudge, setNudge] = useState<{ key: number; at: number } | null>(null);
  if (step !== prev) {
    setPrev(step);
    if (step !== null && (prev === null || step < prev)) setNudge({ key: step, at: Math.min(step * every, T.nudgeFromSeconds * 1000) });
  }
  useEffect(() => {
    if (!nudge) return;
    cue("tick");
    const t = setTimeout(() => setNudge(null), 2200);
    return () => clearTimeout(t);
  }, [nudge]);
  return nudge;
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

/** Over the level after the third poor choice: what went wrong, and that it can't be undone. */
export function MistakeWarning() {
  const w = useSyncExternalStore(mistakeStore.subscribe, mistakeStore.get, mistakeStore.get);
  // Blasted out: that card says it all, and its Enter mustn't be eaten by this one underneath.
  const blasted = useSyncExternalStore(gloom.subscribe, () => !!gloom.get().blasted, () => false);
  useEffect(() => {
    if (!w.open || blasted) return;
    cue("hurt");
    const key = (e: KeyboardEvent) => {
      if (e.key !== "Escape" && e.key !== "Enter") return;
      e.preventDefault();
      e.stopImmediatePropagation();
      mistakeStore.close();
    };
    window.addEventListener("keydown", key, true);
    return () => window.removeEventListener("keydown", key, true);
  }, [w.open, blasted]);
  if (!w.open || !w.level || blasted) return null;
  const creature = GLOOM[w.level]?.creature ?? "The Gloom";
  return (
    <Modal>
      <div role="alertdialog" aria-label="Poor choices">
        <div className="flex items-center gap-2 text-[0.75rem] font-semibold uppercase tracking-[0.2em] text-[#F4A497]">
          <AlertTriangle className="h-4 w-4" /> Warning
        </div>
        <h2 className="mt-1 text-2xl" style={serif}>
          {w.count} poor choices
        </h2>
        <p className="mt-2 text-[0.92rem] leading-snug text-white/80">
          The forest is rotting where they landed, and {creature.toLowerCase()} are gathering. Choices can&apos;t
          be undone: the only way to push the Gloom back is to make better ones from here.
        </p>
        {w.lines.length > 0 && (
          <ol className="mt-3 space-y-1.5">
            {w.lines.map((line, i) => (
              <li key={i} className="rounded-lg bg-black/30 px-3 py-1.5 text-[0.84rem] leading-snug text-white/85">
                {line}
              </li>
            ))}
          </ol>
        )}
        <div className="mt-5 flex justify-end">
          <Primary onClick={() => mistakeStore.close()} autoFocus>
            Keep going
          </Primary>
        </div>
      </div>
    </Modal>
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

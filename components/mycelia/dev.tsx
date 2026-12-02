/**
 * Dev level picker: open /grove?dev=true to jump straight into any level and switch between
 * them. A dev jump plays a throwaway run in this tab only: it is never saved to this browser,
 * never sent to the server, and never posted to the leaderboard. Reload (or pick "Back to my
 * run") to return to the real run.
 */
import { useState } from "react";

import { T } from "@/engine/grove/tuning";

import type { CastId } from "./level1";
import { newRun, type Run } from "./run";

/** `?dev=true` (or `?dev=1`) on the page's URL. */
export function isDevMode() {
  if (typeof window === "undefined") return false;
  const v = new URLSearchParams(window.location.search).get("dev");
  return v === "true" || v === "1";
}

/** Dev runs carry this id prefix: not a UUID, so `onServer()` is false for them. */
export const isDevRun = (run: Run | null | undefined) => !!run && run.id.startsWith("dev_");

/** What the earlier levels are taken to have left behind. */
export type Carry = "perfect" | "fresh" | "poor";

const CAST_IDS: CastId[] = ["morel", "inkcap", "bracket", "puffball", "chanterelle"];
const every = (v: number) => Object.fromEntries(CAST_IDS.map((id) => [id, v])) as Record<CastId, number>;

/** A throwaway run that starts at `level`, with the earlier levels' carry-over set by `carry`. */
export function devRun(level: number, carry: Carry, relaxed: boolean): Run {
  const base = { ...newRun(relaxed), id: `dev_${Date.now()}`, level };
  if (level === 1 || carry === "fresh") return base;
  const good = carry === "perfect";
  return {
    ...base,
    trust: every(good ? 1 : 0.2),
    // Each carry-over only exists once the level that sets it has been played.
    clues: good ? CAST_IDS : [],
    shortcut: level > 2 && good,
    accord: level > 3 ? (good ? "full" : "none") : null,
    causeFound: level > 4 && good,
    energy: good ? 90 : 35,
  };
}

/** The level clock as last shown (LevelBar writes it): time left, ms, or null with no clock. */
export const devClock: { left: number | null } = { left: null };

/** A level's whole time limit, seconds, from the numbers in force now. */
export function limitOf(level: number): number {
  if (level === 1) return T.councilSeconds;
  if (level === 3) return (100 - T.rotStart) / T.rotPerSecond;
  if (level === 5) return T.longDarkSeconds;
  return T.levelSeconds;
}

/**
 * Sets a level's time limit, seconds, in this tab only (the numbers go back on reload). Level 3's
 * limit is how long the rot takes from its start to the pool; Level 5's is the Long Dark's.
 */
export function setLimit(level: number, seconds: number) {
  const sec = Math.max(5, seconds);
  if (level === 1) T.councilSeconds = sec;
  else if (level === 3) T.rotPerSecond = (100 - T.rotStart) / sec;
  else if (level === 5) T.longDarkSeconds = sec;
  else T.levelSeconds = sec;
}

/** Changes the limit so the clock shows `seconds` left right now. */
function leave(level: number, seconds: number) {
  const left = devClock.left;
  if (left === null || left <= 0) return;
  const now = limitOf(level);
  // Levels 3 and 5 run at a pace set by the limit; the others count down from it.
  setLimit(level, level === 3 || level === 5 ? (now * seconds * 1000) / left : now - (left / 1000 - seconds));
}

const LEVEL_NAMES = ["Safe Soil", "Signal Roots", "Knot & Rot", "Spore Logic", "Heartwood Accord"];

/** The floating dev panel: choose a level and the carry-over, then Go. */
export function DevPanel({
  run,
  inLevel,
  onJump,
  onExit,
}: {
  run: Run | null;
  /** A level is on screen (its clock can be changed). */
  inLevel: boolean;
  onJump: (level: number, carry: Carry) => void;
  onExit: () => void;
}) {
  const [open, setOpen] = useState(true);
  const [level, setLevel] = useState(Math.min(5, run?.level ?? 1));
  const [carry, setCarry] = useState<Carry>("perfect");
  const dev = isDevRun(run);
  // Keys typed here must not walk the Elder or pick answers.
  const stop = (e: React.KeyboardEvent) => e.stopPropagation();

  if (!open)
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="fixed bottom-3 right-3 z-1000 rounded-full bg-fuchsia-700 px-3 py-1 text-xs font-bold text-white shadow-lg"
      >
        DEV
      </button>
    );

  return (
    <div
      onKeyDown={stop}
      onKeyUp={stop}
      className="fixed bottom-3 right-3 z-1000 flex flex-col gap-2 rounded-xl border border-fuchsia-400/60 bg-neutral-950 p-3 text-xs text-white shadow-xl"
    >
      <div className="flex items-center justify-between gap-4">
        <b className="text-fuchsia-300">DEV · level picker</b>
        <button type="button" onClick={() => setOpen(false)} className="text-white/60 hover:text-white" aria-label="Hide">
          ✕
        </button>
      </div>
      <label className="flex items-center justify-between gap-2">
        <span>Level</span>
        <select
          value={level}
          onChange={(e) => setLevel(Number(e.target.value))}
          className="rounded bg-white/10 px-2 py-1 text-white"
        >
          {LEVEL_NAMES.map((name, i) => (
            <option key={name} value={i + 1} className="bg-neutral-900">
              {i + 1} · {name}
            </option>
          ))}
        </select>
      </label>
      <label className="flex items-center justify-between gap-2">
        <span>Earlier levels</span>
        <select
          value={carry}
          onChange={(e) => setCarry(e.target.value as Carry)}
          disabled={level === 1}
          className="rounded bg-white/10 px-2 py-1 text-white disabled:opacity-40"
        >
          <option value="perfect" className="bg-neutral-900">Played perfectly</option>
          <option value="fresh" className="bg-neutral-900">Fresh start values</option>
          <option value="poor" className="bg-neutral-900">Played badly</option>
        </select>
      </label>
      <button
        type="button"
        onClick={() => onJump(level, carry)}
        className="rounded bg-fuchsia-600 px-2 py-1 font-bold hover:bg-fuchsia-500"
      >
        Go to level {level}
      </button>
      {dev && inLevel && run && <TimerControl key={`${run.id}-${run.level}`} level={Math.min(5, run.level)} />}
      {dev && (
        <button type="button" onClick={onExit} className="rounded bg-white/10 px-2 py-1 hover:bg-white/20">
          Back to my run
        </button>
      )}
      <p className="max-w-56 text-[10px] leading-snug text-white/50">
        {dev
          ? "Dev run: nothing is saved or sent to the server."
          : "Your real run stays as it is (a level in progress is abandoned)."}
      </p>
    </div>
  );
}

/** Dev run, in a level: the clock's whole limit (prefilled with the one in force), and quick "time left" settings. */
function TimerControl({ level }: { level: number }) {
  const [value, setValue] = useState(() => String(Math.round(limitOf(level))));
  const [note, setNote] = useState<string | null>(null);
  const apply = (seconds: number) => {
    setLimit(level, seconds);
    setValue(String(Math.round(limitOf(level))));
    setNote(`Limit now ${Math.round(limitOf(level))} s`);
  };
  const quick = (seconds: number) => {
    leave(level, seconds);
    setValue(String(Math.round(limitOf(level))));
    setNote(`Clock set to ${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")} left`);
  };
  return (
    <div className="flex flex-col gap-1.5 border-t border-white/10 pt-2">
      <label className="flex items-center justify-between gap-2">
        <span>Time limit (s)</span>
        <input
          type="number"
          min={5}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && Number(value) > 0) apply(Number(value));
          }}
          className="w-20 rounded bg-white/10 px-2 py-1 text-right text-white"
        />
        <button
          type="button"
          onClick={() => Number(value) > 0 && apply(Number(value))}
          className="rounded bg-white/15 px-2 py-1 hover:bg-white/25"
        >
          Set
        </button>
      </label>
      <div className="flex items-center gap-1">
        <span className="mr-auto text-white/60">Leave</span>
        {[300, 180, 60, 20].map((sec) => (
          <button
            key={sec}
            type="button"
            onClick={() => quick(sec)}
            className="rounded bg-white/10 px-1.5 py-0.5 tabular-nums hover:bg-white/20"
          >
            {Math.floor(sec / 60)}:{String(sec % 60).padStart(2, "0")}
          </button>
        ))}
      </div>
      {note && <p className="text-[10px] text-fuchsia-200/80">{note}</p>}
    </div>
  );
}

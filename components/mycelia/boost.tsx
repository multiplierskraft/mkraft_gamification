/**
 * Nitro: hold Shift while moving and the spirit bursts forward. A short burst: the charge
 * empties in about a second and a half and refills in a few seconds; run it dry and it must
 * refill a little before it fires again.
 *
 * The 3D world writes the live state below every frame (no React renders); the gauge reads it
 * in its own animation frame and writes straight to the DOM, so the effect costs next to nothing.
 */
import { useEffect, useRef } from "react";

/** How much faster a full burst moves you. */
export const BOOST_MULT = 2.3;
/** Seconds a full charge lasts, and takes to refill. */
const BURST_S = 1.4;
const REFILL_S = 3.2;
/** After running dry, the charge it needs before it fires again. */
const REARM = 0.35;

export type BoostState = {
  /** 0–1: what's left in the tank. */
  charge: number;
  /** 0–1: how hard the burst is pushing right now (eases in and out). */
  level: number;
  /** Ran dry: waiting to refill to REARM. */
  locked: boolean;
  /** When the current burst began (performance.now()), for the start flash; 0 when not boosting. */
  startedAt: number;
};

export const boost: BoostState = { charge: 1, level: 0, locked: false, startedAt: 0 };

/** One frame of the nitro: `want` is Shift held while moving. Returns the speed multiplier. */
export function stepBoost(want: boolean, dt: number): number {
  const firing = want && !boost.locked && boost.charge > 0;
  if (firing) {
    if (!boost.startedAt) boost.startedAt = performance.now();
    boost.charge = Math.max(0, boost.charge - dt / BURST_S);
    if (boost.charge === 0) boost.locked = true;
  } else {
    boost.startedAt = 0;
    boost.charge = Math.min(1, boost.charge + dt / REFILL_S);
    if (boost.locked && boost.charge >= REARM) boost.locked = false;
  }
  // Kicks in fast, fades out a little slower.
  const target = firing ? 1 : 0;
  boost.level += (target - boost.level) * (1 - Math.exp(-(firing ? 14 : 6) * dt));
  return 1 + (BOOST_MULT - 1) * boost.level;
}

export const resetBoost = () => Object.assign(boost, { charge: 1, level: 0, locked: false, startedAt: 0 });

/**
 * The nitro gauge, and the rush on screen while it fires: a capsule tank that drains and
 * refills, a flash when a burst starts, and speed streaks at the edges of the screen.
 */
export function NitroGauge() {
  const root = useRef<HTMLDivElement>(null);
  const fill = useRef<HTMLDivElement>(null);
  const glow = useRef<HTMLDivElement>(null);
  const label = useRef<HTMLSpanElement>(null);
  const rush = useRef<HTMLDivElement>(null);
  const flash = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let id = 0;
    let last = "";
    const frame = () => {
      id = requestAnimationFrame(frame);
      const lv = boost.level;
      const since = boost.startedAt ? performance.now() - boost.startedAt : Infinity;
      // Only touch the DOM when something visible changed.
      const key = `${boost.charge.toFixed(3)}|${lv.toFixed(2)}|${boost.locked}|${since < 400}`;
      if (key === last) return;
      last = key;
      const firing = lv > 0.05;
      if (fill.current) {
        fill.current.style.transform = `scaleX(${boost.charge})`;
        fill.current.style.filter = boost.locked ? "grayscale(0.85) brightness(0.7)" : `brightness(${1 + lv * 0.6})`;
      }
      if (glow.current) glow.current.style.opacity = String(0.15 + lv * 0.85);
      if (root.current) {
        root.current.style.transform = `scale(${1 + lv * 0.08})`;
        root.current.dataset.firing = String(firing);
      }
      if (label.current)
        label.current.textContent = boost.locked ? "Recharging" : firing ? "Nitro!" : boost.charge >= 1 ? "Ready" : "Charging";
      if (rush.current) {
        rush.current.style.opacity = String(lv * 0.9);
        // The streaks only animate while they can be seen.
        rush.current.dataset.on = String(lv > 0.02);
      }
      if (flash.current) flash.current.style.opacity = since < 400 ? String(0.55 * (1 - since / 400)) : "0";
    };
    id = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(id);
  }, []);

  return (
    <>
      {/* The rush: speed streaks rushing in from the edges, and a cyan flash as a burst fires. */}
      <div ref={rush} className="grove-nitro-rush pointer-events-none absolute inset-0 z-10 opacity-0" aria-hidden />
      <div
        ref={flash}
        className="pointer-events-none absolute inset-0 z-10 opacity-0"
        style={{ background: "radial-gradient(ellipse at center, transparent 35%, rgba(90,220,255,0.55) 100%)" }}
        aria-hidden
      />
      <div
        ref={root}
        className="group pointer-events-none relative flex w-44 origin-left items-center gap-2 rounded-full border border-cyan-300/30 bg-[rgba(6,22,30,0.82)] py-1.5 pl-2 pr-3 backdrop-blur-md transition-transform"
        role="meter"
        aria-label="Nitro: hold Shift while moving"
      >
        <div
          ref={glow}
          className="absolute -inset-1 -z-10 rounded-full opacity-15 blur-md"
          style={{ background: "linear-gradient(90deg, #22d3ee, #3b82f6, #a855f7)" }}
          aria-hidden
        />
        <kbd className="rounded-md border border-cyan-200/40 bg-cyan-300/10 px-1.5 text-[0.66rem] font-bold text-cyan-100">
          Shift
        </kbd>
        <div className="min-w-0 flex-1">
          <div className="flex items-baseline justify-between text-[0.6rem] font-bold uppercase tracking-[0.2em]">
            <span className="text-cyan-200">Nitro</span>
            <span ref={label} className="text-cyan-100/60 group-data-[firing=true]:text-white">
              Ready
            </span>
          </div>
          <div className="relative mt-0.5 h-2 overflow-hidden rounded-full bg-white/10">
            <div
              ref={fill}
              className="grove-nitro-fill absolute inset-0 origin-left rounded-full"
              style={{ background: "linear-gradient(90deg, #22d3ee, #60a5fa 55%, #c084fc)" }}
            />
          </div>
        </div>
      </div>
    </>
  );
}

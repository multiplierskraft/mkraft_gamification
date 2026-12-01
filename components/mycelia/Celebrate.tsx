import { useEffect, useMemo, useState, type CSSProperties } from "react";

import { cue } from "./audio";

/**
 * The end of the run, celebrated: fireworks over the forest for a perfect run, and lanterns of
 * light rising from the Heartwood for a strong one. They play for a while, then fade, and never
 * block a click.
 */

/** How well the whole run went, for the celebration. */
export type Finish = "perfect" | "strong" | null;

/** Perfect: every level won and the Heartwood blooms. Strong: about 80% (health 80+, or 4 of 5 won). */
export function finishOf(won: number, health: number, bloom: boolean): Finish {
  if (won === 5 && bloom) return "perfect";
  if (health >= 80 || won >= 4) return "strong";
  return null;
}

const COLORS = ["#F2B84B", "#ffd98a", "#7fd1a3", "#8fd8ff", "#E86A5A", "#c9a8ff", "#ffffff"];

export function Celebration({ finish, seconds = 9 }: { finish: Finish; seconds?: number }) {
  const [on, setOn] = useState(!!finish);
  useEffect(() => {
    if (!finish) return;
    cue("badge");
    const t = setTimeout(() => setOn(false), seconds * 1000);
    return () => clearTimeout(t);
  }, [finish, seconds]);
  if (!finish || !on) return null;
  return (
    <div className="pointer-events-none fixed inset-0 z-[45] overflow-hidden" aria-hidden>
      {finish === "perfect" ? <Fireworks /> : <RisingLights />}
    </div>
  );
}

/** Bursts at random spots across the top of the screen, one after another. */
function Fireworks() {
  const bursts = useMemo(
    () =>
      Array.from({ length: 14 }, (_, i) => ({
        x: 8 + ((i * 37) % 84),
        y: 12 + ((i * 23) % 38),
        delay: i * 0.55,
        color: COLORS[i % COLORS.length],
      })),
    [],
  );
  return (
    <>
      {bursts.map((b, i) => (
        <div key={i} className="absolute" style={{ left: `${b.x}%`, top: `${b.y}%` }}>
          {/* The rocket going up, then the burst. */}
          <span
            className="absolute h-10 w-[2px] rounded-full"
            style={{
              background: `linear-gradient(${b.color}, transparent)`,
              animation: `launch 0.6s ease-out ${b.delay}s both`,
            }}
          />
          {Array.from({ length: 18 }, (_, k) => {
            const a = (k / 18) * Math.PI * 2;
            const d = 70 + (k % 3) * 22;
            const style = {
              "--dx": `${Math.cos(a) * d}px`,
              "--dy": `${Math.sin(a) * d + 18}px`,
              background: b.color,
              boxShadow: `0 0 10px ${b.color}`,
              animation: `firework 1.5s cubic-bezier(0.15, 0.7, 0.3, 1) ${b.delay + 0.55}s both`,
            } as CSSProperties;
            return <span key={k} className="absolute h-1.5 w-1.5 rounded-full" style={style} />;
          })}
        </div>
      ))}
    </>
  );
}

/** Soft lights drifting up from the bottom of the screen, like lanterns from the Heartwood. */
function RisingLights() {
  const lights = useMemo(
    () =>
      Array.from({ length: 36 }, (_, i) => ({
        x: (i * 29) % 100,
        size: 6 + ((i * 7) % 10),
        delay: (i % 12) * 0.5,
        dur: 5 + ((i * 3) % 4),
        color: COLORS[i % 3],
      })),
    [],
  );
  return (
    <>
      {lights.map((l, i) => (
        <span
          key={i}
          className="absolute bottom-0 rounded-full"
          style={{
            left: `${l.x}%`,
            width: l.size,
            height: l.size,
            background: l.color,
            boxShadow: `0 0 ${l.size * 2}px ${l.color}`,
            animation: `rise-light ${l.dur}s ease-out ${l.delay}s both`,
          }}
        />
      ))}
    </>
  );
}

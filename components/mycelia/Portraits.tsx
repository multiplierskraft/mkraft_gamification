import { useId } from "react";

import { cn } from "@/lib/utils";

import { castOf } from "./cast";
import type { CastId } from "./level1";
import { C } from "./palette";

/** Flat portraits of the cast for the screens: the same characters as in the grove. */

const INK = "#10201f";

/** Mixes two #rrggbb colours: t = 0 is `a`, 1 is `b`. */
function mix(a: string, b: string, t: number) {
  const p = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const [x, y] = [p(a), p(b)];
  return `#${x
    .map((v, i) =>
      Math.round(v + (y[i] - v) * t)
        .toString(16)
        .padStart(2, "0"),
    )
    .join("")}`;
}

export type Mood = "happy" | "calm" | "sad";

/** Two eyes with a glint, cheeks, and a mouth for the mood. */
function Face({ y, mood, gap = 9 }: { y: number; mood: Mood; gap?: number }) {
  const down = mood === "sad" ? 1.5 : 0;
  return (
    <g>
      {[-1, 1].map((s) => (
        <g key={s}>
          <ellipse cx={50 + s * gap} cy={y + down} rx={3.4} ry={4.3} fill={INK} />
          <circle cx={50 + s * gap + 1.2} cy={y + down - 1.6} r={1.3} fill="#fff" />
          <ellipse
            cx={50 + s * (gap + 6.5)}
            cy={y + 6}
            rx={3.6}
            ry={2}
            fill={C.coral}
            opacity={0.5}
          />
          {mood === "sad" && (
            <path
              d={`M${50 + s * (gap - 3.5)} ${y - 6} L${50 + s * (gap + 3)} ${y - 4}`}
              stroke={INK}
              strokeWidth={1.4}
              strokeLinecap="round"
            />
          )}
        </g>
      ))}
      <path
        d={
          mood === "sad"
            ? `M46.5 ${y + 9} Q50 ${y + 6.5} 53.5 ${y + 9}`
            : mood === "happy"
              ? `M45.5 ${y + 6} Q50 ${y + 11} 54.5 ${y + 6}`
              : `M47 ${y + 7} Q50 ${y + 9} 53 ${y + 7}`
        }
        stroke={INK}
        strokeWidth={1.6}
        fill="none"
        strokeLinecap="round"
      />
    </g>
  );
}

/** The Elder: a little floating forest spirit. */
export function SpiritArt({ className, mood = "happy" }: { className?: string; mood?: Mood }) {
  const id = useId();
  return (
    <svg viewBox="0 0 100 100" className={className} aria-hidden>
      <defs>
        <radialGradient id={`${id}b`} cx="42%" cy="36%" r="70%">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="0.55" stopColor="#e6f8df" />
          <stop offset="1" stopColor="#a9e3ab" />
        </radialGradient>
        <radialGradient id={`${id}g`}>
          <stop offset="0" stopColor="#bfeec4" stopOpacity="0.6" />
          <stop offset="1" stopColor="#bfeec4" stopOpacity="0" />
        </radialGradient>
      </defs>
      <circle cx="50" cy="54" r="48" fill={`url(#${id}g)`} />
      <path d="M33 68 Q36 90 62 94 Q52 85 58 74 Z" fill={`url(#${id}b)`} />
      {[-1, 1].map((s) => (
        <ellipse
          key={s}
          cx={50 + s * 27}
          cy={66}
          rx={6.5}
          ry={4}
          transform={`rotate(${s * 30} ${50 + s * 27} 66)`}
          fill="#d8f3d2"
        />
      ))}
      <circle cx="50" cy="54" r="27" fill={`url(#${id}b)`} />
      <path d="M50 28 Q50 22 51 17" stroke={C.moss} strokeWidth="2.2" fill="none" />
      <ellipse cx="44" cy="16" rx="6.5" ry="3.4" transform="rotate(-28 44 16)" fill="#7cc46a" />
      <ellipse cx="57.5" cy="15" rx="6.5" ry="3.4" transform="rotate(28 57.5 15)" fill="#8fd27a" />
      <Face y={55} mood={mood} />
    </svg>
  );
}

/** One of the five mushrooms, drawn from its look in the grove. */
export function MushroomArt({
  id,
  className,
  mood = "calm",
  lit = 1,
}: {
  id: CastId;
  className?: string;
  mood?: Mood;
  /** 0 (dim, afraid) to 1 (glowing). */
  lit?: number;
}) {
  const uid = useId();
  const look = castOf(id).look;
  const cap = mix(look.cap, look.glow, 0.25);
  const capHi = mix(cap, "#ffffff", 0.35);
  const stem = mix(look.stem, C.ivory, 0.45);
  const grad = `url(#${uid}c)`;
  const stemGrad = `url(#${uid}s)`;
  let body;
  if (id === "puffball") {
    body = (
      <>
        <rect x="40" y="70" width="20" height="20" rx="8" fill={stemGrad} />
        <circle cx="50" cy="52" r="30" fill={grad} />
        {[
          [36, 36, 3.2],
          [55, 30, 2.6],
          [66, 44, 2.2],
          [42, 46, 1.8],
        ].map(([x, y, r]) => (
          <circle key={`${x}`} cx={x} cy={y} r={r} fill="#fff" opacity="0.65" />
        ))}
        <Face y={58} mood={mood} />
      </>
    );
  } else {
    const cfg = {
      morel: {
        cap: "M12 58 Q14 18 50 16 Q86 18 88 58 Q50 66 12 58Z",
        stemY: 52,
        face: 70,
      },
      inkcap: {
        cap: "M27 62 Q24 16 50 8 Q76 16 73 62 Q50 67 27 62Z",
        stemY: 56,
        face: 73,
      },
      chanterelle: {
        cap: "M8 36 Q22 28 36 34 Q50 26 64 34 Q78 28 92 36 Q84 52 62 58 L38 58 Q16 52 8 36Z",
        stemY: 50,
        face: 69,
      },
      bracket: {
        cap: "M10 50 Q50 30 90 50 Q90 60 50 62 Q10 60 10 50Z M22 36 Q50 18 78 36 Q78 44 50 46 Q22 44 22 36Z",
        stemY: 54,
        face: 71,
      },
    }[id];
    body = (
      <>
        <path
          d={`M38 ${cfg.stemY} L62 ${cfg.stemY} L64 86 Q64 92 56 92 L44 92 Q36 92 36 86 Z`}
          fill={stemGrad}
        />
        <path d={cfg.cap} fill={grad} />
        {id === "morel" &&
          [
            [32, 34, 4],
            [50, 26, 3.4],
            [67, 36, 3.6],
            [42, 46, 2.6],
            [60, 49, 2.4],
            [24, 50, 2.2],
            [78, 51, 2.2],
          ].map(([x, y, r]) => (
            <circle key={`${x}`} cx={x} cy={y} r={r} fill="#fff" opacity="0.7" />
          ))}
        {id === "inkcap" &&
          [38, 44, 50, 56, 62].map((x) => (
            <path
              key={x}
              d={`M${x} ${x === 50 ? 14 : 20} Q${x + (x - 50) * 0.15} 40 ${x + (x - 50) * 0.3} 62`}
              stroke="#ffffff"
              strokeOpacity="0.18"
              strokeWidth="1.4"
              fill="none"
            />
          ))}
        <Face y={cfg.face} mood={mood} gap={7.5} />
      </>
    );
  }
  return (
    <svg
      viewBox="0 0 100 100"
      className={className}
      style={{ filter: `saturate(${0.45 + lit * 0.55}) brightness(${0.62 + lit * 0.38})` }}
      aria-hidden
    >
      <defs>
        <linearGradient id={`${uid}c`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={capHi} />
          <stop offset="1" stopColor={cap} />
        </linearGradient>
        <linearGradient id={`${uid}s`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor={mix(stem, "#ffffff", 0.3)} />
          <stop offset="1" stopColor={mix(stem, "#000000", 0.08)} />
        </linearGradient>
        <radialGradient id={`${uid}g`}>
          <stop offset="0" stopColor={look.glow} stopOpacity={0.55 * lit} />
          <stop offset="1" stopColor={look.glow} stopOpacity="0" />
        </radialGradient>
      </defs>
      <circle cx="50" cy="52" r="50" fill={`url(#${uid}g)`} />
      {body}
    </svg>
  );
}

/** A round framed portrait, ringed in the character's colour. */
export function Portrait({
  id,
  size = 48,
  mood,
  lit,
  ring,
  className,
}: {
  /** A cast member, or "elder" for you. */
  id: CastId | "elder";
  size?: number;
  mood?: Mood;
  lit?: number;
  /** Ring colour; defaults to the character's glow. */
  ring?: string;
  className?: string;
}) {
  const color = ring ?? (id === "elder" ? "#bfeec4" : castOf(id).look.glow);
  return (
    <span
      className={cn(
        "relative grid shrink-0 place-items-center overflow-hidden rounded-full",
        className,
      )}
      style={{
        width: size,
        height: size,
        background: "radial-gradient(circle at 50% 40%, #1d4a43, #0a1f1d 75%)",
        boxShadow: `0 0 0 1.5px ${color}aa, 0 0 18px ${color}33`,
      }}
    >
      {id === "elder" ? (
        <SpiritArt className="h-[92%] w-[92%]" mood={mood} />
      ) : (
        <MushroomArt id={id} className="mt-[8%] h-[95%] w-[95%]" mood={mood} lit={lit} />
      )}
    </span>
  );
}

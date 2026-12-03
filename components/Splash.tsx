"use client";

/**
 * The opening card for a game page: AAROHAN's mark and name, the game, and MultipliersKraft's
 * logo, for ten seconds while the game loads underneath, then it fades away. Shown on every
 * visit to /orbit and /grove.
 */
import Image from "next/image";
import { useEffect, useState, type CSSProperties } from "react";

import { BrandLogo } from "@/components/Brand";
import aarohanMark from "@/public/brand/aarohan-mark.svg";

const SHOWN_MS = 10_000;
const FADE_MS = 600;

export type SplashTheme = {
  /** The game's name, under AAROHAN. */
  game: string;
  /** A short line about it. */
  tagline: string;
  /** The accent colour of the game (glow, rule, progress). */
  accent: string;
  /** Background, centre then edges. */
  glow: string;
  base: string;
};

export const ORBIT_SPLASH: SplashTheme = {
  game: "Orbital Horizon",
  tagline: "A five-day leadership mission, forty-one days from Earth",
  accent: "#5fd4e8",
  glow: "#123049",
  base: "#05070d",
};

export const GROVE_SPLASH: SplashTheme = {
  game: "Tree of Life · The Trust Grove",
  tagline: "Five levels of leadership, rooted in trust",
  accent: "#F2B84B",
  glow: "#16443a",
  base: "#061512",
};

// Fixed positions, so the server's and the browser's first render agree.
const STARS = Array.from({ length: 46 }, (_, i) => ({
  left: (i * 37.7) % 100,
  top: (i * 61.3 + 7) % 100,
  size: 1 + ((i * 7) % 3),
  delay: ((i * 13) % 30) / 10,
}));

export function Splash({ theme }: { theme: SplashTheme }) {
  const [stage, setStage] = useState<"on" | "leaving" | "gone">("on");

  useEffect(() => {
    // The card is in the server's HTML, so it has been on screen since the page loaded; count
    // from then. (Arriving by a link inside the app, the page loaded long ago: count from now.)
    const sinceLoad = performance.now();
    const shown = sinceLoad < SHOWN_MS * 2 ? Math.min(sinceLoad, SHOWN_MS - FADE_MS) : 0;
    const leave = setTimeout(() => setStage("leaving"), SHOWN_MS - FADE_MS - shown);
    const gone = setTimeout(() => setStage("gone"), SHOWN_MS - shown);
    return () => {
      clearTimeout(leave);
      clearTimeout(gone);
    };
  }, []);

  if (stage === "gone") return null;
  const vars = { "--splash-accent": theme.accent } as CSSProperties;

  return (
    <div
      role="status"
      aria-label={`AAROHAN: ${theme.game}, by MultipliersKraft`}
      className="splash fixed inset-0 z-[100] flex flex-col items-center justify-center overflow-hidden px-6 text-center"
      style={{
        ...vars,
        background: `radial-gradient(ellipse at 50% 42%, ${theme.glow} 0%, ${theme.base} 68%)`,
        opacity: stage === "leaving" ? 0 : 1,
        transition: `opacity ${FADE_MS}ms ease`,
      }}
    >
      {/* Stars, and slow rings behind the mark. */}
      <div aria-hidden className="pointer-events-none absolute inset-0">
        {STARS.map((s, i) => (
          <span
            key={i}
            className="splash-star absolute rounded-full bg-white"
            style={{
              left: `${s.left}%`,
              top: `${s.top}%`,
              width: s.size,
              height: s.size,
              animationDelay: `${s.delay}s`,
            }}
          />
        ))}
        {[0, 1, 2].map((i) => (
          <span
            key={i}
            className="splash-ring absolute left-1/2 top-[40%] rounded-full border"
            style={{ animationDelay: `${i * 0.9}s` }}
          />
        ))}
      </div>

      <div className="relative flex flex-col items-center">
        <div className="splash-mark relative">
          <span
            aria-hidden
            className="splash-halo absolute inset-[-30%] rounded-full"
          />
          <Image
            src={aarohanMark}
            alt=""
            priority
            className="relative h-28 w-28 sm:h-32 sm:w-32"
          />
        </div>

        <h1
          className="splash-word mt-7 text-[2.9rem] font-semibold text-[#f6ead0] sm:text-6xl"
          style={{ fontFamily: "var(--font-fraunces), Georgia, serif" }}
        >
          AAROHAN
        </h1>
        <div className="splash-rule mt-4 h-px w-40" />
        <div
          className="splash-game mt-4 text-[0.82rem] font-semibold uppercase tracking-[0.34em]"
          style={{ color: theme.accent }}
        >
          {theme.game}
        </div>
        <p
          className="splash-game mt-2 max-w-md text-[0.95rem] text-white/60"
          style={{ animationDelay: "1.5s" }}
        >
          {theme.tagline}
        </p>
      </div>

      <div className="splash-brand absolute bottom-[7vh] flex flex-col items-center">
        <div className="text-[0.66rem] uppercase tracking-[0.4em] text-white/45">
          Presented by
        </div>
        <BrandLogo priority className="mt-3 h-auto w-36 sm:w-44" />
      </div>

      <div
        aria-hidden
        className="absolute bottom-0 left-0 h-[3px] w-full bg-white/5"
      >
        <div
          className="splash-progress h-full"
          style={{ animationDuration: `${SHOWN_MS}ms` }}
        />
      </div>
    </div>
  );
}

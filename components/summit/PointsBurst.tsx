import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { metricIcon } from "@/components/summit/icons";
import type { LucideIcon } from "lucide-react";

import { sfx } from "@/components/summit/sound";
import type { GameState } from "@/engine/summit/types";
import { cn } from "@/lib/utils";

import { METRIC_KEYS, Portrait, useWorld } from "./meta";

type Chip = {
  key: string;
  value: number;
  label: string;
  /** Where the points land: a HUD meter or a person on the team rail. */
  target: string;
  icon?: LucideIcon;
  color?: string;
  person?: string;
};

const HOLD_MS = 900;
const FLY_MS = 650;

/**
 * After every decision, the points it won or lost pop up in the middle of the screen
 * and fly to the meter (or person) they belong to, which then bumps.
 */
export function PointsBurst({ s }: { s: GameState }) {
  const w = useWorld();
  const r = s.report;
  const [burst, setBurst] = useState<{ id: string; chips: Chip[] } | null>(null);
  const seen = useRef<string | null>(null);

  useEffect(() => {
    if (!r || seen.current === r.id) return;
    seen.current = r.id;
    const chips: Chip[] = [];
    for (const k of METRIC_KEYS) {
      const d = r.after[k] - r.before[k];
      if (!d) continue;
      const ui = w.metrics[k];
      chips.push({
        key: k,
        value: d,
        label: ui.short,
        target: `[data-metric="${k}"]`,
        icon: metricIcon(ui.icon),
        color: ui.color,
      });
    }
    for (const p of r.people) {
      if (!p.relationship) continue;
      const c = w.characters.find((x) => x.id === p.id);
      chips.push({
        key: `p-${p.id}`,
        value: p.relationship,
        label: `${c?.name.split(" ").filter((x) => x !== "Dr.")[0] ?? ""} trust`,
        target: `[data-char="${p.id}"]`,
        person: p.id,
      });
    }
    if (!chips.length) return;
    setBurst({ id: r.id, chips });
    const net = chips.reduce((a, c) => a + c.value, 0);
    sfx(net >= 0 ? "rise" : "fall");
  }, [r, w]);

  // Cleared on its own clock, so closing the report early doesn't strand the chips.
  useEffect(() => {
    if (!burst) return;
    const t = setTimeout(() => setBurst(null), HOLD_MS + FLY_MS + 200 + burst.chips.length * 90);
    return () => clearTimeout(t);
  }, [burst]);

  if (!burst) return null;
  return (
    <div
      className="pointer-events-none fixed inset-x-0 top-[38%] z-[60] flex flex-wrap justify-center gap-2 px-4"
      aria-live="polite"
    >
      {burst.chips.map((c, i) => (
        <FlyingChip key={`${burst.id}-${c.key}`} chip={c} index={i} />
      ))}
    </div>
  );
}

function FlyingChip({ chip, index }: { chip: Chip; index: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const Icon = chip.icon;
  const up = chip.value > 0;

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const delay = index * 90;
    const pop = el.animate(
      [
        { opacity: 0, transform: "translateY(16px) scale(0.5)" },
        { opacity: 1, transform: "translateY(0) scale(1.15)", offset: 0.6 },
        { opacity: 1, transform: "translateY(0) scale(1)" },
      ],
      { duration: 380, delay, easing: "cubic-bezier(.2,.9,.3,1.2)", fill: "forwards" },
    );
    // The first visible match: hidden copies (e.g. the rail on a small screen) have no box.
    const target = [...document.querySelectorAll<HTMLElement>(chip.target)].find(
      (e) => e.getClientRects().length > 0,
    );
    const timers: ReturnType<typeof setTimeout>[] = [];
    if (reduced || !target) {
      timers.push(
        setTimeout(
          () =>
            el.animate([{ opacity: 1 }, { opacity: 0 }], {
              duration: 400,
              fill: "forwards",
            }),
          HOLD_MS + delay,
        ),
      );
    } else {
      timers.push(
        setTimeout(() => {
          const from = el.getBoundingClientRect();
          const to = target.getBoundingClientRect();
          const dx = to.left + to.width / 2 - (from.left + from.width / 2);
          const dy = to.top + to.height / 2 - (from.top + from.height / 2);
          el.animate(
            [
              { transform: "translate(0,0) scale(1)", opacity: 1 },
              {
                transform: `translate(${dx * 0.55}px, ${dy * 0.45 - 40}px) scale(0.8)`,
                opacity: 1,
                offset: 0.55,
              },
              { transform: `translate(${dx}px, ${dy}px) scale(0.35)`, opacity: 0.2 },
            ],
            { duration: FLY_MS, easing: "cubic-bezier(.5,0,.6,1)", fill: "forwards" },
          );
        }, HOLD_MS + delay),
        // Landing: the meter or person it reached glows and bumps.
        setTimeout(
          () => {
            const glow = up ? "oklch(0.78 0.16 150 / 0.75)" : "oklch(0.65 0.22 25 / 0.75)";
            target.animate(
              [
                { transform: "scale(1)", boxShadow: "0 0 0 0 transparent" },
                { transform: "scale(1.08)", boxShadow: `0 0 22px 4px ${glow}`, offset: 0.35 },
                { transform: "scale(1)", boxShadow: "0 0 0 0 transparent" },
              ],
              { duration: 600, easing: "ease-out" },
            );
          },
          HOLD_MS + delay + FLY_MS - 80,
        ),
      );
    }
    return () => {
      pop.cancel();
      timers.forEach(clearTimeout);
    };
  }, [chip.target, index, up]);

  return (
    <div
      ref={ref}
      className={cn(
        "flex items-center gap-2 rounded-full border-2 py-1.5 pl-1.5 pr-4 opacity-0 shadow-[0_10px_30px_rgba(0,0,0,0.55)] backdrop-blur-md",
        up
          ? "border-rise/70 bg-[oklch(0.25_0.06_150/0.92)]"
          : "border-fall/70 bg-[oklch(0.24_0.07_25/0.92)]",
      )}
    >
      {chip.person ? (
        <Portrait id={chip.person} size={30} />
      ) : (
        <span
          className="grid h-[30px] w-[30px] place-items-center rounded-full bg-black/40"
          style={{ color: chip.color }}
        >
          {Icon && <Icon className="h-4 w-4" />}
        </span>
      )}
      <span
        className={cn("hud-num text-2xl font-bold leading-none", up ? "text-rise" : "text-fall")}
      >
        {up ? "+" : "−"}
        {Math.abs(chip.value)}
      </span>
      <span className="text-[0.95rem] font-semibold text-ivory">{chip.label}</span>
    </div>
  );
}

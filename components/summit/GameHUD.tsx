import {
  Activity,
  Clock,
  Home,
  Hourglass,
  Info,
  Pause,
  Snowflake,
  Volume2,
  VolumeX,
  Wind,
} from "lucide-react";
import { metricIcon } from "@/components/summit/icons";
import { useEffect, useRef, useState } from "react";

import { chapterOf, expeditionHealth, fmtClock, morale, weatherOf } from "@/engine/summit/engine";
import { medallionById } from "@/engine/summit/medallions";
import type { GameState, MetricKey } from "@/engine/summit/types";
import { useSoundSettings } from "@/components/summit/useGame";
import { cn } from "@/lib/utils";

import { HudButton, impactArrows, METRIC_KEYS, useWorld } from "./meta";
import { HudMedallionBar, MEDALLION_TIER_CLASS, MedallionBadge } from "./Medallions";

/** Holds the old number while the points fly in, then counts to the new one. */
function useLanded(v: number, delay = 1350, duration = 550) {
  const [shown, setShown] = useState(v);
  const from = useRef(v);
  useEffect(() => {
    const start = from.current;
    if (start === v) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      from.current = v;
      setShown(v);
      return;
    }
    let raf = 0;
    const t = setTimeout(() => {
      const t0 = performance.now();
      const step = (now: number) => {
        const k = Math.min(1, (now - t0) / duration);
        const val = Math.round(start + (v - start) * (1 - (1 - k) ** 3));
        from.current = val;
        setShown(val);
        if (k < 1) raf = requestAnimationFrame(step);
      };
      raf = requestAnimationFrame(step);
    }, delay);
    return () => {
      clearTimeout(t);
      cancelAnimationFrame(raf);
    };
  }, [v, delay, duration]);
  return shown;
}

function Vital({ k, v, preview }: { k: MetricKey; v: number; preview?: number }) {
  const world = useWorld();
  const ui = world.metrics[k];
  const shown = useLanded(v);
  const Icon = metricIcon(ui.icon);
  return (
    <div
      data-metric={k}
      className={cn(
        "group relative flex min-w-0 flex-1 items-center gap-2 rounded-md px-2 py-1 transition-colors hover:bg-white/5",
        shown < 30 && "animate-pulse",
      )}
      title={`${ui.label} — ${ui.hint}`}
    >
      <span
        className="hud-medallion grid h-8 w-8 shrink-0 place-items-center"
        style={{
          color: ui.color,
          boxShadow: shown < 30 ? "0 0 14px -2px var(--danger)" : undefined,
        }}
      >
        <Icon className="h-4 w-4" />
      </span>
      <span className="min-w-0">
        <span className="flex items-baseline gap-1.5">
          <span className="hud-num text-lg leading-none text-ivory">{shown}</span>
          <span
            className={cn(
              "hidden font-mono text-[0.7rem] uppercase tracking-wide xl:inline",
              shown < 30 ? "text-fall" : shown < 50 ? "text-amber-300/80" : "text-muted-foreground",
            )}
          >
            {status(shown)}
          </span>
        </span>
        <span className="relative mt-1 block h-[3px] w-full min-w-12 overflow-hidden rounded-full bg-white/10">
          <span
            className="block h-full rounded-full transition-[width] duration-500"
            style={{ width: `${shown}%`, background: ui.color }}
          />
          <span
            className="absolute inset-y-0 left-[40%] w-px bg-fall"
            title="Below 40 costs you the full success"
          />
        </span>
        <span className="hud-label mt-0.5 block truncate text-[0.7rem] text-muted-foreground">
          {ui.short}
        </span>
      </span>
      {preview ? (
        <span
          className={cn(
            "pointer-events-none absolute -top-1 right-1 animate-pulse font-mono text-xs font-bold",
            preview > 0 ? "text-rise" : "text-fall",
          )}
          title="Projected effect of the decision you're looking at"
        >
          {impactArrows(preview)}
        </span>
      ) : null}
    </div>
  );
}

function status(v: number) {
  return v >= 75 ? "Strong" : v >= 50 ? "Holding" : v >= 30 ? "Strained" : "Critical";
}

export function GameHUD({
  s,
  onMenu,
  onInfo,
  onHome,
  unlockedMedallions = [],
  recentMedallions = [],
  onEquipMedallion,
  onAcknowledgeRecentMedallions,
  preview,
}: {
  s: GameState;
  onMenu: () => void;
  onInfo: () => void;
  onHome?: () => void;
  unlockedMedallions?: string[];
  recentMedallions?: string[];
  onEquipMedallion?: (id: string | null) => void;
  onAcknowledgeRecentMedallions?: () => void;
  /** Effects of the hovered decision — shown as direction and size, not exact numbers. */
  preview?: Partial<Record<MetricKey, number>>;
}) {
  const ch = chapterOf(s);
  const weather = weatherOf(s);
  const span = ch.deadlineClock - ch.startClock;
  const used = Math.max(0, Math.min(1, (s.clock - ch.startClock) / span));
  const R = 46;
  const C = 2 * Math.PI * R;
  const snd = useSoundSettings();
  const world = useWorld();
  const unread = s.inbox.filter((m) => !m.read).length;
  const prog = world.formatProgress(s.altitude);
  const mountain = world.visual === "mountain";
  const weatherWord = mountain
    ? weather > 0.6
      ? "Storm"
      : weather > 0.35
        ? "Squall"
        : "Clear"
    : weather > 0.6
      ? "Critical"
      : weather > 0.35
        ? "Tense"
        : "Calm";
  const WeatherIcon = mountain ? (weather > 0.6 ? Wind : Snowflake) : Activity;
  const health = Math.round(expeditionHealth(s));
  const vitalsAvg = Math.round(METRIC_KEYS.reduce((a, k) => a + s.metrics[k], 0) / 4);
  const teamMorale = Math.round(morale(s));
  const allUnlocked = new Set([...(s.medallions ?? []), ...unlockedMedallions]);
  const equipped =
    s.equippedMedallion && allUnlocked.has(s.equippedMedallion)
      ? medallionById(s.equippedMedallion)
      : undefined;

  return (
    <header className="pointer-events-none relative z-30 flex items-start justify-center gap-3 px-3 pt-2">
      {/* Left: leadership vitals */}
      <div className="hud-panel pointer-events-auto mt-2 flex flex-1 items-stretch justify-end gap-1 rounded-l-xl px-2 py-1.5">
        {/* Overall health: what the ending is judged on, built from the four vitals beside it */}
        <div
          className="flex shrink-0 flex-col justify-center rounded-md border border-gold/30 bg-gold/5 px-2.5 py-1"
          title={`Overall health ${health} = ¾ × average of the four vitals (${vitalsAvg}) + ¼ × ${world.teamLabel.toLowerCase()} morale (${teamMorale}). The ending is judged on this, and no vital may fall below 40.`}
        >
          <span className="hud-num text-lg leading-none text-gold">{health}</span>
          <span className="hud-label mt-1 block text-[0.66rem] text-gold-soft">Health</span>
          <span className="hidden text-[0.62rem] leading-tight text-muted-foreground xl:block">
            ¾ vitals · ¼ morale
          </span>
        </div>
        <span className="mx-0.5 w-px self-stretch bg-white/10" aria-hidden />
        {METRIC_KEYS.map((k) => (
          <Vital key={k} k={k} v={s.metrics[k]} preview={preview?.[k]} />
        ))}
      </div>

      {/* Centre: altitude dial */}
      <div className="pointer-events-auto relative -mb-6 grid h-[118px] w-[118px] shrink-0 place-items-center">
        <div
          className={cn(
            "hud-medallion absolute inset-0",
            equipped && MEDALLION_TIER_CLASS[equipped.tier],
            recentMedallions.length > 0 && "hud-medallion-unlocked-glow",
          )}
        />
        <svg className="absolute inset-0 -rotate-90" viewBox="0 0 118 118">
          <circle cx="59" cy="59" r={R} fill="none" stroke="oklch(1 0 0 / 0.08)" strokeWidth="3" />
          <circle
            cx="59"
            cy="59"
            r={R}
            fill="none"
            stroke={used > 0.8 ? "var(--danger)" : "var(--gold)"}
            strokeWidth="3"
            strokeDasharray={C}
            strokeDashoffset={C * used}
            strokeLinecap="round"
            style={{ transition: "stroke-dashoffset 1s ease, stroke 0.6s" }}
          />
        </svg>
        <div className="relative text-center">
          <div className="hud-num text-[1.6rem] leading-none text-ivory">{prog.value}</div>
          <div className="hud-label mt-0.5 text-[0.7rem] text-gold-soft">{prog.unit}</div>
          <div
            className={cn(
              "mt-1 flex items-center justify-center gap-1 text-[0.75rem] font-medium",
              weather > 0.6 ? "text-fall" : "text-sky-200/70",
            )}
            title={`${world.pressureName} reflects how much strain the team is under`}
          >
            <WeatherIcon className="h-3 w-3" />
            {weatherWord}
          </div>
        </div>
        {equipped && (
          <MedallionBadge
            def={equipped}
            unlocked
            equipped
            newlyUnlocked={recentMedallions.includes(equipped.id)}
            size="xs"
            className="absolute -bottom-1.5 z-10 shadow-lg"
          />
        )}
      </div>

      {/* Right: time, tokens, day track */}
      <div className="hud-panel pointer-events-auto mt-2 flex flex-1 items-center gap-3 rounded-r-xl px-3 py-1.5">
        <div
          className="flex items-center gap-2"
          title="Time Tokens: your attention this chapter. 1:1s cost one."
        >
          <Hourglass className="h-4 w-4 text-gold" />
          <div>
            <div className="flex gap-1">
              {Array.from({ length: ch.tokens }).map((_, i) => (
                <span
                  key={i}
                  className={cn(
                    "h-3 w-3 rotate-45 border transition-all duration-500",
                    i < s.tokens ? "border-gold bg-gold" : "border-white/20 bg-transparent",
                  )}
                />
              ))}
            </div>
            <div className="hud-label mt-1 text-[0.68rem] text-muted-foreground">Time tokens</div>
          </div>
        </div>

        <span className="h-8 w-px bg-[var(--hud-line)]" />

        <div className="min-w-0" title="Clock → deadline for this chapter">
          <div className="flex items-center gap-1.5">
            <Clock className="h-3.5 w-3.5 text-muted-foreground" />
            <span className="hud-num text-base leading-none text-ivory">{fmtClock(s.clock)}</span>
            <span className="hud-num text-[0.78rem] text-muted-foreground">
              / {fmtClock(ch.deadlineClock)}
            </span>
          </div>
          <div className="hud-label mt-1 truncate text-[0.68rem] text-muted-foreground">
            {ch.day}
          </div>
        </div>

        <span className="h-8 w-px bg-[var(--hud-line)]" />

        <HudMedallionBar
          runUnlocked={s.medallions ?? []}
          crossRunUnlocked={unlockedMedallions}
          recentUnlocked={recentMedallions}
          equippedId={s.equippedMedallion}
          onEquip={onEquipMedallion}
          onAcknowledgeRecent={onAcknowledgeRecentMedallions}
        />

        <span className="h-8 w-px bg-[var(--hud-line)]" />

        <div className="flex items-center gap-1">
          <HudButton
            sound="open"
            onClick={onInfo}
            className="relative flex items-center gap-1.5 rounded-md px-2 py-1 text-[0.82rem] text-ivory/80 hover:bg-white/5 hover:text-ivory"
            aria-label="Mission info: objectives, inbox, timeline, skills"
          >
            <Info className="h-4 w-4 text-gold" />
            <span className="hud-label hidden xl:inline">Mission info</span>
            {unread > 0 && (
              <span className="absolute -right-0.5 -top-0.5 grid h-3.5 min-w-3.5 place-items-center rounded-full bg-fall px-1 font-mono text-[0.68rem] font-bold text-background">
                {unread}
              </span>
            )}
          </HudButton>
          <HudButton
            onClick={snd.toggleAmbient}
            className={cn(
              "grid h-7 w-7 place-items-center rounded-md transition-colors hover:bg-white/5 hover:text-ivory",
              snd.ambient ? "text-gold" : "text-muted-foreground",
            )}
            aria-label={snd.ambient ? "Pause ambient sound" : "Play ambient sound"}
            title={snd.ambient ? "Ambient audio: ON" : "Ambient audio: OFF"}
          >
            <Wind className="h-4 w-4" />
          </HudButton>
          <HudButton
            onClick={snd.toggleMute}
            className="grid h-7 w-7 place-items-center rounded-md text-muted-foreground hover:bg-white/5 hover:text-ivory"
            aria-label={snd.muted ? "Unmute" : "Mute"}
            title={snd.muted ? "Sound: MUTED" : "Sound: ON"}
          >
            {snd.muted ? (
              <VolumeX className="h-4 w-4 text-fall" />
            ) : (
              <Volume2 className="h-4 w-4" />
            )}
          </HudButton>
          {onHome && (
            <HudButton
              onClick={onHome}
              className="grid h-7 w-7 place-items-center rounded-md text-muted-foreground hover:bg-white/5 hover:text-ivory"
              aria-label="Return to Base Camp (Home)"
              title="Return to Base Camp (Home)"
            >
              <Home className="h-4 w-4" />
            </HudButton>
          )}
          <HudButton
            onClick={onMenu}
            className="grid h-7 w-7 place-items-center rounded-md text-muted-foreground hover:bg-white/5 hover:text-ivory"
            aria-label="Pause menu"
            title="Options & Pause Menu"
          >
            <Pause className="h-4 w-4" />
          </HudButton>
        </div>
      </div>
    </header>
  );
}

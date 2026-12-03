import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Flag,
  Lock,
  Sparkles,
  Users,
} from "lucide-react";
import { metricIcon } from "@/components/summit/icons";
import { useEffect, useState, type ReactNode } from "react";

import {
  expeditionHealth,
  morale,
  newGame,
  PARTIAL_HEALTH,
  SUCCESS_FLOOR,
  SUCCESS_HEALTH,
} from "@/engine/summit/engine";
import { sfx } from "@/components/summit/sound";
import { cn } from "@/lib/utils";

import { Glossed } from "./Glossed";
import { Avatar, HudButton, METRIC_KEYS, useWorld } from "./meta";
import { WorldScene } from "./WorldScene";

const SCENES = [
  { id: "situation", label: "Situation" },
  { id: "goal", label: "Your goal" },
  { id: "team", label: "Your team" },
] as const;

const delay = (s: number) => ({ animationDelay: `${s}s` });

/**
 * The animated mission briefing: six short scenes over the live 3D world.
 * Plays before every new mission; replayable from the pause menu.
 */
export function MissionBriefing({
  onDone,
  doneLabel,
}: {
  onDone: () => void;
  doneLabel?: string;
}) {
  const w = useWorld();
  const [i, setI] = useState(0);
  const [lvl, setLvl] = useState(0);
  const scene = SCENES[i].id;

  useEffect(() => {
    setLvl(scene === "team" ? 1 : 0);
  }, [scene]);

  const go = (n: number) => {
    if (n < 0) return;
    if (n >= SCENES.length) {
      onDone();
      return;
    }
    sfx("open");
    setI(n);
  };

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight" || e.key === "Enter") go(i + 1);
      if (e.key === "ArrowLeft") go(i - 1);
      if (e.key === "Escape") onDone();
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });

  const last = i === SCENES.length - 1;

  return (
    <div className="fixed inset-0 z-50 overflow-hidden bg-background">
      <WorldScene
        level={lvl}
        progress={0}
        pressure={scene === "situation" ? 0.45 : 0.2}
        cinematic
        showLabels={false}
        className="absolute inset-0 h-full w-full"
      />
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-background via-background/85 to-background/30" />
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-40 bg-gradient-to-t from-background to-transparent" />

      <div className="relative z-10 flex h-full flex-col pt-14">
        <header className="flex items-center justify-between px-8 pt-4">
          <div className="hud-label text-[0.78rem] text-gold-soft">
            {w.kind} · {w.title} · Mission briefing
          </div>
          <HudButton
            onClick={onDone}
            className="rounded-full border border-white/10 px-3 py-1 text-[0.82rem] text-muted-foreground hover:text-ivory"
          >
            Skip briefing
          </HudButton>
        </header>

        <main
          key={scene}
          className="min-h-0 flex-1 overflow-y-auto px-8 py-6 sm:px-14"
        >
          {scene === "situation" && <Situation />}
          {scene === "goal" && <Goal />}
          {scene === "team" && <Team />}
        </main>

        <footer className="flex flex-wrap items-center justify-between gap-4 px-8 pb-6">
          <div
            className="flex gap-1.5"
            role="tablist"
            aria-label="Briefing progress"
          >
            {SCENES.map((sc, n) => (
              <button
                key={sc.id}
                role="tab"
                aria-selected={n === i}
                onClick={() => go(n)}
                className="group flex flex-col items-start gap-1"
              >
                <span
                  className={cn(
                    "h-1 w-16 rounded-full transition-colors duration-500",
                    n < i ? "bg-gold/70" : n === i ? "bg-gold" : "bg-white/15",
                  )}
                />
                <span
                  className={cn(
                    "hud-label text-[0.68rem] transition-colors",
                    n === i
                      ? "text-gold-soft"
                      : "text-muted-foreground group-hover:text-ivory",
                  )}
                >
                  {sc.label}
                </span>
              </button>
            ))}
          </div>
          <div className="flex items-center gap-2">
            {i > 0 && (
              <HudButton
                onClick={() => go(i - 1)}
                className="hud-panel flex items-center gap-1.5 rounded-full px-4 py-2 text-ivory/80 hover:text-ivory"
              >
                <ArrowLeft className="h-4 w-4" />
                <span className="hud-label text-xs">Back</span>
              </HudButton>
            )}
            <HudButton
              sound={null}
              onClick={() => go(i + 1)}
              autoFocus
              className="flex items-center gap-2 rounded-full border border-gold bg-gold/90 px-6 py-2.5 text-background hover:bg-gold"
            >
              <span className="hud-label text-xs font-semibold">
                {last ? (doneLabel ?? "Continue") : "Next"}
              </span>
              <ArrowRight className="h-4 w-4" />
            </HudButton>
          </div>
        </footer>
      </div>
    </div>
  );
}

function SceneTitle({
  eyebrow,
  children,
}: {
  eyebrow: string;
  children: ReactNode;
}) {
  return (
    <>
      <div className="hud-label animate-fade-in text-[0.8rem] text-gold-soft">
        {eyebrow}
      </div>
      <h1 className="animate-rise-in mt-2 max-w-3xl font-display text-4xl leading-tight text-ivory sm:text-5xl">
        {children}
      </h1>
    </>
  );
}

// ─────────────────────────────────────────────── 1 · Situation

function Situation() {
  const w = useWorld();
  const icons = [AlertTriangle, Sparkles, Users];
  return (
    <div className="max-w-3xl">
      <div className="hud-label animate-fade-in text-[0.8rem] text-gold-soft">
        The situation
      </div>
      <h1
        className="animate-title mt-3 font-display text-6xl text-ivory sm:text-7xl"
        style={{ letterSpacing: "0.02em" }}
      >
        {w.title}
      </h1>
      <p
        className="animate-rise-in mt-4 font-display text-2xl leading-snug text-gold-soft"
        style={delay(0.6)}
      >
        {w.briefing.you}
      </p>
      <div className="mt-8 space-y-3">
        {w.briefing.beats.map((b, n) => {
          const Icon = icons[n];
          return (
            <div
              key={b}
              className="hud-panel animate-toast-in flex items-start gap-4 rounded-xl p-4"
              style={delay(1.2 + n * 0.7)}
            >
              <span className="hud-medallion grid h-10 w-10 shrink-0 place-items-center text-gold">
                <Icon className="h-4 w-4" />
              </span>
              <p className="pt-2 text-[1.02rem] leading-relaxed text-ivory/90">
                <Glossed text={b} />
              </p>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────── 2 · Goal

function Goal() {
  const w = useWorld();
  const start = w.startMetrics;
  // Same formula the engine judges the ending with, so the numbers here match the HUD.
  const fresh = newGame(0, w.id);
  const startHealth = Math.round(expeditionHealth(fresh));
  const startVitals = Math.round(
    METRIC_KEYS.reduce((a, k) => a + start[k], 0) / 4,
  );
  const startMorale = Math.round(morale(fresh));
  const tiers = [
    {
      key: "summit" as const,
      rule: `Overall health ${SUCCESS_HEALTH}+ and every vital above ${SUCCESS_FLOOR}`,
      cls: "border-rise/50 bg-rise/10",
    },
    {
      key: "partial" as const,
      rule: `Overall health ${PARTIAL_HEALTH}+`,
      cls: "border-amber-300/40 bg-amber-300/10",
    },
    {
      key: "retreat" as const,
      rule: `Overall health below ${PARTIAL_HEALTH}`,
      cls: "border-fall/40 bg-fall/10",
    },
  ];
  return (
    <div className="max-w-5xl">
      <SceneTitle eyebrow="Your goal">
        <span className="flex items-start gap-3">
          <Flag className="mt-2 h-8 w-8 shrink-0 text-gold" />
          {w.goal}
        </span>
      </SceneTitle>

      <div className="mt-8 grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        {/* Vitals */}
        <div
          className="hud-panel animate-rise-in rounded-2xl p-5"
          style={delay(0.4)}
        >
          <div className="eyebrow mb-1">Your four vitals</div>
          <p className="mb-4 text-[0.8rem] text-muted-foreground">
            Every decision moves them. Keep all four above the red line.
          </p>
          <div className="space-y-3.5">
            {METRIC_KEYS.map((k, n) => {
              const ui = w.metrics[k];
              const Icon = metricIcon(ui.icon);
              return (
                <div key={k}>
                  <div className="flex items-center justify-between text-[0.82rem]">
                    <span className="flex items-center gap-2 text-ivory">
                      <Icon className="h-4 w-4" style={{ color: ui.color }} />{" "}
                      {ui.label}
                    </span>
                    <span className="hud-num text-muted-foreground">
                      start {start[k]}
                    </span>
                  </div>
                  <div className="relative mt-1.5 h-2.5 overflow-hidden rounded-full bg-white/10">
                    <div
                      className="h-full origin-left rounded-full"
                      style={{
                        width: `${start[k]}%`,
                        background: ui.color,
                        animation: `grow-x 1s cubic-bezier(0.22,1,0.36,1) ${0.7 + n * 0.15}s both`,
                      }}
                    />
                    <span
                      className="absolute inset-y-0 w-0.5 bg-fall"
                      style={{ left: `${SUCCESS_FLOOR}%` }}
                    />
                  </div>
                  <p className="mt-1 text-[0.82rem] text-muted-foreground">
                    {ui.hint}
                  </p>
                </div>
              );
            })}
          </div>
        </div>

        {/* Outcome ladder */}
        <div
          className="hud-panel animate-rise-in rounded-2xl p-5"
          style={delay(0.7)}
        >
          <div className="eyebrow mb-1">How the mission is judged</div>
          <p className="mb-4 text-[0.8rem] text-muted-foreground">
            At the end, your overall team energy decides the outcome. You'll see
            where you're heading after every decision.
          </p>
          <div className="mb-4 rounded-lg border border-gold/30 bg-gold/5 p-3 text-[0.82rem] leading-snug text-ivory/85">
            <div className="eyebrow mb-1 text-gold-soft">
              How overall team energy is worked out
            </div>
            <div className="font-mono text-[0.8rem] text-ivory">
              ¾ × average of your four vitals + ¼ × {w.teamLabel.toLowerCase()}{" "}
              morale
            </div>
            <p className="mt-1 text-muted-foreground">
              Morale is how your people feel: how much they trust you and how
              stressed they are. Today: vitals average {startVitals}, morale{" "}
              {startMorale} → health {startHealth}. No single vital may drop
              below {SUCCESS_FLOOR} for the best ending.
            </p>
          </div>
          <div className="grid grid-cols-[56px_minmax(0,1fr)] gap-4">
            <svg viewBox="0 0 56 240" className="h-60 w-14" aria-hidden>
              <rect
                x="20"
                y="0"
                width="16"
                height={240 * (1 - SUCCESS_HEALTH / 100)}
                rx="4"
                fill="#34d399"
                fillOpacity="0.35"
              />
              <rect
                x="20"
                y={240 * (1 - SUCCESS_HEALTH / 100)}
                width="16"
                height={240 * ((SUCCESS_HEALTH - PARTIAL_HEALTH) / 100)}
                fill="#e0a84a"
                fillOpacity="0.35"
              />
              <rect
                x="20"
                y={240 * (1 - PARTIAL_HEALTH / 100)}
                width="16"
                height={240 * (PARTIAL_HEALTH / 100)}
                rx="4"
                fill="#e0694a"
                fillOpacity="0.3"
              />
              <g
                style={{
                  transform: `translateY(${240 * (1 - startHealth / 100)}px)`,
                  transition: "transform 1.6s cubic-bezier(0.22,1,0.36,1)",
                }}
              >
                <path
                  d="M4 0 L18 0"
                  stroke="var(--gold)"
                  strokeWidth="2"
                  className="animate-draw"
                  pathLength={1}
                  style={delay(1.4)}
                />
                <circle
                  cx="28"
                  cy="0"
                  r="6"
                  fill="var(--gold)"
                  className="animate-pop"
                  style={delay(1.6)}
                />
              </g>
            </svg>
            <div className="flex flex-col justify-between gap-3">
              {tiers.map((t, n) => (
                <div
                  key={t.key}
                  className={cn(
                    "animate-toast-in rounded-lg border p-3",
                    t.cls,
                  )}
                  style={delay(1 + n * 0.25)}
                >
                  <div className="font-display text-lg leading-tight text-ivory">
                    {w.outcomes[t.key].title}
                  </div>
                  <div className="text-[0.84rem] text-muted-foreground">
                    {t.rule}
                  </div>
                </div>
              ))}
              <p
                className="animate-fade-in text-[0.84rem] text-gold-soft"
                style={delay(1.8)}
              >
                ● You start around {startHealth}.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────── 3 · Team

function Team() {
  const w = useWorld();
  const crew = w.characters;
  const R = 190;
  const cx = 280;
  const cy = 230;
  const pts = crew.map((_, n) => {
    const a = -Math.PI / 2 + (n / crew.length) * Math.PI * 2;
    return { x: cx + Math.cos(a) * R, y: cy + Math.sin(a) * R };
  });
  return (
    <div className="grid max-w-6xl items-center gap-8 lg:grid-cols-[minmax(0,1fr)_560px]">
      <div>
        <SceneTitle eyebrow="Your team">
          Nobody has the full picture.
        </SceneTitle>
        <p
          className="animate-rise-in mt-4 max-w-md text-[1.02rem] leading-relaxed text-ivory/85"
          style={delay(0.3)}
        >
          Each person owns part of the problem — and holds one thing they
          haven't told anyone. Talk to them privately to unlock it. The team
          only succeeds when the right information reaches you in time.
        </p>
        <div
          className="animate-fade-in mt-5 flex items-center gap-2 text-[0.8rem] text-gold-soft"
          style={delay(2.4)}
        >
          <Lock className="h-4 w-4" /> {crew.length} secrets to uncover
        </div>
      </div>

      <div className="relative mx-auto h-[460px] w-[560px] max-w-full">
        <svg
          viewBox="0 0 560 460"
          className="absolute inset-0 h-full w-full"
          aria-hidden
        >
          {pts.map((p, n) => (
            <path
              key={n}
              d={`M${cx} ${cy} L${p.x} ${p.y}`}
              stroke="var(--gold)"
              strokeOpacity="0.5"
              strokeWidth="1.25"
              fill="none"
              pathLength={1}
              className="animate-draw"
              style={delay(0.5 + n * 0.2)}
            />
          ))}
          <circle
            cx={cx}
            cy={cy}
            r={R}
            fill="none"
            stroke="#e9e4d8"
            strokeOpacity="0.08"
            strokeDasharray="3 6"
          />
        </svg>

        {/* You */}
        <div
          className="absolute -translate-x-1/2 -translate-y-1/2"
          style={{ left: cx, top: cy }}
        >
          <span className="animate-ring absolute inset-0 rounded-full border border-gold/50" />
          <div className="hud-medallion animate-pop relative grid h-24 w-24 place-items-center text-center">
            <div>
              <div className="font-mono text-[0.72rem] uppercase tracking-wide text-gold">
                You
              </div>
              <div className="font-display text-sm leading-tight text-ivory">
                {w.leaderTitle}
              </div>
            </div>
          </div>
        </div>

        {crew.map((c, n) => (
          <div
            key={c.id}
            className="animate-pop absolute w-40 -translate-x-1/2 -translate-y-1/2 text-center"
            style={{ left: pts[n].x, top: pts[n].y, ...delay(0.9 + n * 0.2) }}
          >
            <div className="relative mx-auto w-fit">
              <Avatar c={c} size={56} />
              <span className="absolute -bottom-1 -right-1 grid h-5 w-5 place-items-center rounded-full border border-gold/50 bg-background text-gold">
                <Lock className="h-2.5 w-2.5" />
              </span>
            </div>
            <div className="mt-1 text-[0.8rem] font-semibold text-ivory">
              {c.name}
            </div>
            <div className="font-mono text-[0.7rem] uppercase tracking-wide text-muted-foreground">
              {c.role}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

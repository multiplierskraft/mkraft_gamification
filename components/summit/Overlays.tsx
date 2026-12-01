import {
  AlertTriangle,
  Bell,
  BookOpen,
  CheckCircle2,
  Circle,
  Mountain,
  Repeat,
  ScrollText,
  Sparkles,
  X,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { chapterOf, eventById, morale, pressure } from "@/engine/summit/engine";
import type { GameState, Toast } from "@/engine/summit/types";
import { cn } from "@/lib/utils";

import { Glossed } from "./Glossed";
import { DeltaChips, fromName, HudButton, Portrait, useWorld } from "./meta";
import { TodayFocus } from "./Skills";

const TOAST_ICON = {
  decision: Sparkles,
  event: Bell,
  consequence: Repeat,
  meeting: Sparkles,
  crisis: AlertTriangle,
  milestone: Mountain,
};

const TOAST_KIND: Record<Toast["kind"], string> = {
  decision: "Decision",
  event: "Just happened",
  consequence: "Echo",
  meeting: "1:1",
  crisis: "War Room",
  milestone: "Update",
};

/** A short-lived notice: what kind it is, where it came from, what it changed. Hover to keep it. */
function ToastItem({ t, onDone }: { t: Toast; onDone: () => void }) {
  const done = useRef(onDone);
  done.current = onDone;
  const [hover, setHover] = useState(false);
  const ms = t.kind === "consequence" ? 15000 : 10000;
  useEffect(() => {
    if (hover) return;
    const id = setTimeout(() => done.current(), ms);
    return () => clearTimeout(id);
  }, [ms, hover]);
  const Icon = TOAST_ICON[t.kind];
  const tone =
    t.tone === "bad"
      ? "text-fall"
      : t.tone === "good"
        ? "text-rise"
        : t.tone === "warn"
          ? "text-amber-300"
          : "text-gold";
  return (
    <div
      className={cn(
        "hud-panel animate-toast-in pointer-events-auto w-[300px] overflow-hidden rounded-xl",
        t.tone === "bad" && "border-fall/50",
        t.tone === "good" && "border-rise/40",
        t.tone === "warn" && "border-amber-400/40",
      )}
      role="status"
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
    >
      <div className="flex items-start gap-2.5 p-2.5">
        <Icon className={cn("mt-0.5 h-4 w-4 shrink-0", tone)} />
        <div className="min-w-0 flex-1">
          <div
            className={cn(
              "hud-label text-[0.66rem]",
              t.kind === "consequence" ? "text-sky-200/90" : tone,
            )}
          >
            {TOAST_KIND[t.kind]}
            {t.source && (
              <span className="normal-case tracking-normal text-muted-foreground">
                {" "}
                · from “{t.source}”
              </span>
            )}
          </div>
          <div className="line-clamp-2 text-[0.86rem] font-semibold leading-snug text-ivory">
            {t.title}
          </div>
          <p className="mt-0.5 line-clamp-3 text-[0.78rem] leading-snug text-muted-foreground">
            <Glossed text={t.text} />
          </p>
          {t.effects && Object.values(t.effects).some(Boolean) && (
            <div className="mt-1.5">
              <DeltaChips effects={t.effects} size="xs" labeled />
            </div>
          )}
        </div>
        <button
          onClick={onDone}
          className="-mr-1 -mt-1 rounded p-1 text-muted-foreground hover:text-ivory"
          aria-label="Dismiss"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
      {/* Time left before it closes by itself; pauses while hovered */}
      <div className="h-0.5 bg-white/10">
        <div
          className="h-full origin-left bg-white/30"
          style={{
            animation: `shrink-x ${ms}ms linear forwards`,
            animationPlayState: hover ? "paused" : "running",
          }}
        />
      </div>
    </div>
  );
}

/** Pop-up notices. Day-plan jobs report in the jobs tracker instead, so they are left out here. */
export function ToastStack({ s, onDismiss }: { s: GameState; onDismiss: (id: string) => void }) {
  return (
    <div className="pointer-events-none flex flex-col gap-2">
      {s.toasts
        .filter((t) => !t.fromPlan)
        .map((t) => (
          <ToastItem key={t.id} t={t} onDone={() => onDismiss(t.id)} />
        ))}
    </div>
  );
}

export function ObjectivesPanel({ s }: { s: GameState }) {
  const ch = chapterOf(s);
  return (
    <div className="hud-panel pointer-events-auto w-[300px] rounded-r-2xl rounded-l-md p-3">
      <div className="flex items-center gap-2">
        <span className="hud-medallion grid h-9 w-9 place-items-center text-gold">
          <Mountain className="h-4 w-4" />
        </span>
        <div>
          <div className="hud-label text-[0.8rem] text-ivory">{ch.title}</div>
          <div className="font-mono text-[0.7rem] uppercase tracking-wide text-muted-foreground">
            {ch.day} · Round {Math.min(s.roundInChapter + 1, ch.rounds)}/{ch.rounds}
          </div>
        </div>
      </div>
      <div className="mt-2 h-1 overflow-hidden rounded-full bg-white/10">
        <span
          className="block h-full rounded-full bg-gold transition-[width] duration-700"
          style={{ width: `${(s.roundInChapter / ch.rounds) * 100}%` }}
        />
      </div>
      <TodayFocus s={s} />
      <ul className="mt-2.5 space-y-1.5">
        {ch.objectives.map((o) => {
          const [n, total] = o.progress(s);
          const done = n >= total;
          return (
            <li key={o.id} className="flex items-start gap-2 text-[0.82rem]">
              {done ? (
                <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rise" />
              ) : (
                <Circle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted-foreground" />
              )}
              <span className={cn("flex-1 leading-snug", done ? "text-ivory" : "text-ivory/70")}>
                {o.label}
                {total > 1 && (
                  <span className="hud-num ml-1 text-muted-foreground">
                    ({n}/{total})
                  </span>
                )}
              </span>
              <span className="shrink-0 font-mono text-[0.7rem] text-gold-soft/80">{o.reward}</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export type PanelId = "objectives" | "inbox" | "log" | "profile";

export function BottomDock({ s, onPanel }: { s: GameState; onPanel: (p: PanelId) => void }) {
  const world = useWorld();
  const unread = s.inbox.filter((m) => !m.read).length;
  const p = pressure(s);
  const mo = morale(s);
  const echoes = s.pending.length;
  const btn = (id: PanelId, Icon: typeof Bell, label: string, badge?: number) => (
    <HudButton
      sound="open"
      onClick={() => onPanel(id)}
      className="group relative flex flex-col items-center gap-1"
      aria-label={label}
    >
      <span className="hud-medallion grid h-12 w-12 place-items-center text-ivory/80 transition-all group-hover:scale-105 group-hover:text-gold">
        <Icon className="h-5 w-5" />
      </span>
      <span className="hud-label text-[0.68rem] text-muted-foreground group-hover:text-ivory">
        {label}
      </span>
      {badge ? (
        <span className="hud-num absolute -right-1 -top-1 grid h-4 min-w-4 place-items-center rounded-full bg-fall px-1 text-[0.7rem] font-bold text-background">
          {badge}
        </span>
      ) : null}
    </HudButton>
  );

  return (
    <div className="pointer-events-auto flex items-end justify-center gap-4">
      {btn("inbox", Bell, "Inbox", unread)}
      {btn("log", ScrollText, "Timeline")}
      <div className="hud-panel mb-4 w-[280px] rounded-lg px-3 py-2">
        <div className="flex items-center gap-2">
          <span className="hud-label w-16 text-[0.7rem] text-fall">{world.pressureName}</span>
          <span className="h-2 flex-1 overflow-hidden rounded-sm bg-white/10">
            <span
              className="block h-full bg-gradient-to-r from-fall/60 to-fall transition-[width] duration-700"
              style={{ width: `${p}%` }}
            />
          </span>
          <span className="hud-num w-6 text-right text-[0.75rem] text-ivory/80">{p}</span>
        </div>
        <div className="mt-1.5 flex items-center gap-2">
          <span className="hud-label w-16 text-[0.7rem] text-sky-300">Morale</span>
          <span className="h-2 flex-1 overflow-hidden rounded-sm bg-white/10">
            <span
              className="block h-full bg-gradient-to-r from-sky-400/60 to-sky-300 transition-[width] duration-700"
              style={{ width: `${mo}%` }}
            />
          </span>
          <span className="hud-num w-6 text-right text-[0.75rem] text-ivory/80">{mo}</span>
        </div>
        <div className="mt-1.5 flex items-center justify-between font-mono text-[0.68rem] uppercase tracking-wide text-muted-foreground">
          <span
            className="flex items-center gap-1"
            title="Decisions whose consequences haven't landed yet"
          >
            <Repeat className="h-3 w-3 text-sky-200/70" /> {echoes} echo{echoes === 1 ? "" : "es"}{" "}
            pending
          </span>
          <span>{s.evidence.length} observations</span>
        </div>
      </div>
      {btn("profile", BookOpen, "Fingerprint")}
    </div>
  );
}

export function EventModal({ s, onChoose }: { s: GameState; onChoose: (id: string) => void }) {
  const world = useWorld();
  const e = s.activeEvent ? eventById(s, s.activeEvent) : null;
  if (!e?.choices) return null;
  const person = e.from && e.from in s.chars ? e.from : null;
  return (
    <div className="fixed inset-0 z-40 grid place-items-center p-4">
      <div className="absolute inset-0 bg-black/65 backdrop-blur-[3px] animate-fade-in" />
      <div className="danger-edge animate-crit-edge pointer-events-none absolute inset-0" />
      <div
        className="hud-panel animate-rise-in relative w-full max-w-3xl rounded-2xl p-6"
        role="alertdialog"
        aria-label={e.title}
      >
        <div className="flex items-start gap-4">
          {person ? (
            <Portrait id={person} size={64} ring={s.chars[person].relationship} />
          ) : (
            <span className="hud-medallion grid h-16 w-16 shrink-0 place-items-center text-fall">
              <AlertTriangle className="h-7 w-7" />
            </span>
          )}
          <div>
            <div className="hud-label text-[0.75rem] text-fall">
              Critical event · {fromName(world, e.from ?? "system")}
            </div>
            <h3 className="font-display text-3xl leading-tight text-ivory">{e.title}</h3>
            <p className="mt-1.5 max-w-xl text-sm text-muted-foreground">
              <Glossed text={e.text} />
            </p>
          </div>
        </div>
        <div className="mt-5 grid gap-3 sm:grid-cols-3">
          {e.choices.map((c, i) => (
            <HudButton
              key={c.id}
              sound="play"
              onClick={() => onChoose(c.id)}
              className="game-card animate-deal-in flex flex-col p-4 text-left"
              style={{ animationDelay: `${i * 0.08}s` }}
            >
              <span className="font-display text-lg leading-tight text-ivory">{c.label}</span>
              <span className="mt-1.5 text-[0.84rem] leading-snug text-muted-foreground">
                <Glossed text={c.detail} inert />
              </span>
              <span className="mt-auto flex items-center justify-between pt-3 font-mono text-[0.7rem] uppercase tracking-wide text-muted-foreground">
                <span>{c.minutes ? `${c.minutes} min` : "Instant"}</span>
                <span className="text-gold-soft">Choose →</span>
              </span>
            </HudButton>
          ))}
        </div>
        <p className="mt-4 text-center text-[0.78rem] text-muted-foreground">
          There's no right answer here — only the one you can stand behind later.
        </p>
      </div>
    </div>
  );
}

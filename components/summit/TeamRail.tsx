import { ClipboardList, Lock, MessageSquare, X } from "lucide-react";
import { useRef, useState } from "react";

import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { chapterOf } from "@/engine/summit/engine";
import type { CharacterDef, CharId, GameState } from "@/engine/summit/types";
import type { Reaction } from "./Hints";
import { cn } from "@/lib/utils";

import { Avatar, HudButton, impactArrows, Pips, Portrait, useWorld } from "./meta";

const moodTone = (mood: string) =>
  /Overwhelmed|Withdrawn|Defensive/.test(mood)
    ? "text-fall"
    : /Strained|Guarded/.test(mood)
      ? "text-amber-300"
      : "text-rise";

export function TeamRail({
  s,
  onOpen,
  preview,
}: {
  s: GameState;
  onOpen: (id: CharId) => void;
  /** How each person would react to the decision being hovered. */
  preview?: Reaction[];
}) {
  const world = useWorld();
  const jobs = useJobs(s);
  return (
    <aside className="hud-panel pointer-events-auto flex w-[210px] flex-col gap-1 rounded-xl p-2">
      <div className="flex flex-col items-start gap-1 px-1 pb-1">
        <span className="hud-label text-[0.72rem] text-gold-soft">{world.teamLabel}</span>
        <JobsPopover s={s} jobs={jobs} />
      </div>
      {jobs.summary && (
        <p className="mx-1 mb-1 rounded-md border border-gold/25 bg-gold/5 px-2 py-1 text-[0.72rem] leading-snug text-ivory/85">
          {jobs.summary}
        </p>
      )}
      {world.characters.map(({ id }) => {
        const c = s.chars[id];
        const m = world.characters.find((x) => x.id === id)!;
        const metToday = s.meetingsThisChapter.includes(id);
        const pv = preview?.find((p) => p.id === id);
        const job = jobs.people[id];
        return (
          <HudButton
            key={id}
            data-char={id}
            sound="open"
            onClick={() => onOpen(id)}
            className={cn(
              "group relative flex items-center gap-2 rounded-lg p-1 text-left transition-colors hover:bg-white/5",
              job?.away && "opacity-60",
              pv && (pv.dir > 0 ? "bg-rise/10" : "bg-fall/10"),
            )}
          >
            <span className="relative">
              <Portrait id={id} size={38} ring={c.relationship} />
              {pv && (
                <span
                  className={cn(
                    "absolute -right-1 -top-1 grid h-5 min-w-5 place-items-center rounded-full px-1 font-mono text-[0.72rem] font-bold text-background",
                    pv.dir > 0 ? "bg-rise" : "bg-fall",
                  )}
                  title="How they'd likely take the decision you're looking at"
                >
                  {impactArrows(pv.dir * (pv.strong ? 4 : 1))}
                </span>
              )}
            </span>
            <span className="min-w-0 flex-1">
              <span className="flex items-center justify-between gap-1">
                <span className="truncate text-[0.8rem] font-semibold text-ivory group-hover:text-gold-soft">
                  {m.name}
                </span>
                {metToday && (
                  <MessageSquare className="h-3 w-3 text-gold" aria-label="Met this chapter" />
                )}
              </span>
              <span
                className={cn(
                  "block truncate font-mono text-[0.72rem] uppercase tracking-wide",
                  moodTone(c.mood),
                )}
              >
                {c.mood}
              </span>
              <span className="mt-1 flex items-center gap-1.5">
                <span className="font-mono text-[0.68rem] uppercase text-muted-foreground">
                  Stress
                </span>
                <span className="h-1 flex-1 overflow-hidden rounded-full bg-white/10">
                  <span
                    className="block h-full rounded-full transition-[width] duration-700"
                    style={{
                      width: `${c.stress}%`,
                      background:
                        c.stress >= 75 ? "var(--danger)" : c.stress >= 55 ? "#e0a84a" : "#7dd3fc",
                    }}
                  />
                </span>
              </span>
              {job && (
                <span
                  className={cn(
                    "mt-0.5 block truncate text-[0.68rem]",
                    job.away ? "text-amber-300" : "text-ivory/60",
                  )}
                  title={job.away ?? job.line}
                >
                  {job.away ?? job.line}
                </span>
              )}
            </span>
          </HudButton>
        );
      })}
      <p className="px-1 pt-1 text-[0.72rem] leading-snug text-muted-foreground">
        Ring = relationship. Open a dossier to hold a {world.conversationName} (1 token).
      </p>
    </aside>
  );
}

type PersonJob = { line: string; full: string[]; away?: string };

/** Each person's standing duty (from the world) and today's plan job, in one place. */
function useJobs(s: GameState) {
  const world = useWorld();
  const duties = world.duties?.people(s) ?? {};
  const plan = s.plans?.[s.chapter];
  const tasks = chapterOf(s).plan?.tasks ?? [];
  const people: Partial<Record<CharId, PersonJob>> = {};
  for (const { id } of world.characters) {
    const d = duties[id];
    const today = tasks.filter((t) => plan?.assign[t.id] === id).map((t) => t.label);
    const full = [
      ...(d ? [d.job] : []),
      ...(today.length ? [`Today's job: ${today.join(", ")}`] : []),
    ];
    if (!full.length && !d?.away) continue;
    people[id] = {
      line: d?.job ?? `Today: ${today.join(", ")}`,
      full,
      away: d?.away,
    };
  }
  return {
    title: world.duties?.title ?? "Who's doing what",
    summary: world.duties?.summary(s) ?? null,
    people,
  };
}

/** The full list, for when the one-line version on the rail gets cut off. */
function JobsPopover({ s, jobs }: { s: GameState; jobs: ReturnType<typeof useJobs> }) {
  const world = useWorld();
  const ids = world.characters.map((c) => c.id).filter((id) => jobs.people[id]);
  // Worlds without standing duties already list today's jobs in the jobs tracker.
  if (!world.duties || !ids.length) return null;
  return (
    <Popover>
      <PopoverTrigger
        className="flex items-center gap-1 rounded-full border border-gold/40 px-2 py-0.5 text-[0.68rem] text-gold-soft hover:bg-gold/10"
        aria-label={jobs.title}
      >
        <ClipboardList className="h-3 w-3" /> {jobs.title}
      </PopoverTrigger>
      <PopoverContent
        side="right"
        align="start"
        className="z-[80] w-80 border-gold/40 bg-background/95 p-3 backdrop-blur-md"
      >
        <div className="hud-label text-[0.72rem] text-gold-soft">{jobs.title}</div>
        {jobs.summary && <p className="mt-1 text-[0.82rem] text-ivory/90">{jobs.summary}</p>}
        <ul className="mt-2 space-y-2">
          {ids.map((id) => {
            const j = jobs.people[id]!;
            const m = world.characters.find((c) => c.id === id)!;
            return (
              <li key={id} className="flex items-start gap-2">
                <Portrait id={id} size={28} ring={s.chars[id].relationship} />
                <span className="min-w-0 text-[0.8rem] leading-snug">
                  <span className="font-semibold text-ivory">{m.name}</span>
                  {j.away && <span className="block text-amber-300">{j.away}</span>}
                  {j.full.map((f) => (
                    <span key={f} className="block text-ivory/75">
                      {f}
                    </span>
                  ))}
                </span>
              </li>
            );
          })}
        </ul>
      </PopoverContent>
    </Popover>
  );
}

export function CharacterDossier({
  s,
  id,
  onClose,
  onMeet,
}: {
  s: GameState;
  id: CharId;
  onClose: () => void;
  onMeet: () => void;
}) {
  const world = useWorld();
  const m = world.characters.find((x) => x.id === id)!;
  const c = s.chars[id];
  const canMeet = s.phase === "play" && s.tokens >= 1 && !s.activeEvent;
  const knowsCoaching = c.meetings > 0;

  return (
    <div
      className="fixed inset-0 z-50 grid place-items-center bg-black/70 p-4 backdrop-blur-sm animate-fade-in"
      onClick={onClose}
    >
      <div
        className="hud-panel relative grid w-full max-w-4xl overflow-hidden rounded-2xl md:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-label={`${m.name} dossier`}
      >
        <HudButton
          onClick={onClose}
          className="absolute right-3 top-3 z-10 grid h-8 w-8 place-items-center rounded-full bg-black/50 text-ivory/80 hover:text-ivory"
          aria-label="Close"
        >
          <X className="h-4 w-4" />
        </HudButton>

        {/* Portrait side: tilts in 3D toward the pointer, with depth and a light glare */}
        <TiltPortrait m={m} mood={c.mood} />

        {/* Stats side */}
        <div className="space-y-4 p-6">
          <div className="flex items-start justify-between gap-3 pr-8">
            <div>
              <div className="eyebrow">Current state</div>
              <div className={cn("font-display text-2xl", moodTone(c.mood))}>{c.mood}</div>
            </div>
            <div className="text-right">
              <div className="eyebrow">{world.conversationName}s held</div>
              <div className="hud-num text-2xl text-ivory">{c.meetings}</div>
            </div>
          </div>

          <div className="space-y-2 rounded-lg border border-white/10 bg-black/25 p-3">
            {[
              ["Relationship", c.relationship, "var(--gold)"],
              ["Confidence", c.confidence, "#7dd3fc"],
              ["Stress", c.stress, c.stress >= 75 ? "var(--danger)" : "#e0a84a"],
            ].map(([label, v, color]) => (
              <div key={label as string} className="flex items-center gap-3">
                <span className="w-24 font-mono text-[0.72rem] uppercase tracking-wide text-muted-foreground">
                  {label}
                </span>
                <Pips value={v as number} color={color as string} count={14} animate />
                <span className="hud-num ml-auto text-xs text-ivory">{v}</span>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-2 gap-3 text-[0.84rem]">
            <div>
              <div className="eyebrow mb-1">Motivated by</div>
              <p className="text-ivory/85">{m.motivation}</p>
            </div>
            <div>
              <div className="eyebrow mb-1">Style</div>
              <p className="text-ivory/85">{m.communicationStyle}</p>
            </div>
            <div>
              <div className="eyebrow mb-1">Needs</div>
              <p className="text-ivory/85">{m.needs}</p>
            </div>
            <div>
              <div className="eyebrow mb-1">Triggers</div>
              <p className="text-ivory/85">{m.stressors}</p>
            </div>
          </div>

          <div className="rounded-lg border border-white/10 bg-black/25 p-3">
            <div className="eyebrow mb-1">Last interaction</div>
            <p className="text-[0.86rem] text-ivory/80">“{c.lastNote}”</p>
          </div>

          <div
            className={cn(
              "rounded-lg border p-3",
              knowsCoaching ? "border-gold/40 bg-gold/5" : "border-dashed border-white/15",
            )}
          >
            <div className="eyebrow mb-1 flex items-center gap-1.5">
              {!knowsCoaching && <Lock className="h-3 w-3" />} What they haven't told you
            </div>
            <p className="text-[0.86rem] text-ivory/85">
              {knowsCoaching
                ? m.hidden
                : `Hold a ${world.conversationName} to unlock what only they know — and a coaching read.`}
            </p>
            {knowsCoaching && (
              <p className="mt-2 text-[0.82rem] text-gold-soft">Coach: {m.coachingTip}</p>
            )}
          </div>

          <HudButton
            sound="open"
            disabled={!canMeet}
            onClick={onMeet}
            className="flex w-full items-center justify-between rounded-lg border border-gold/60 bg-gradient-to-r from-gold/25 to-gold/5 px-4 py-3 text-ivory transition-all hover:from-gold/40 disabled:border-white/10 disabled:from-transparent disabled:text-muted-foreground"
          >
            <span className="flex items-center gap-2 font-display text-lg">
              <MessageSquare className="h-4 w-4" /> Hold a {world.conversationName} with {m.name}
            </span>
            <span className="hud-num text-xs">
              {canMeet ? "−1 token · 30m" : s.tokens < 1 ? "No tokens left" : "Not now"}
            </span>
          </HudButton>
        </div>
      </div>
    </div>
  );
}

/** The dossier photo as a card you can tilt: the image, the name and a glare sit at different depths. */
function TiltPortrait({ m, mood }: { m: CharacterDef; mood: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [tilt, setTilt] = useState({ x: 0, y: 0, gx: 50, gy: 30, on: false });
  const reduced =
    typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const move = (e: React.PointerEvent) => {
    if (reduced || !ref.current) return;
    const r = ref.current.getBoundingClientRect();
    const px = (e.clientX - r.left) / r.width;
    const py = (e.clientY - r.top) / r.height;
    setTilt({ x: (0.5 - py) * 9, y: (px - 0.5) * 11, gx: px * 100, gy: py * 100, on: true });
  };
  const tone = /Overwhelmed|Withdrawn|Defensive/.test(mood)
    ? "#fb7185"
    : /Strained|Guarded/.test(mood)
      ? "#fbbf24"
      : /Aligned|Receptive|Expectant|Steady/.test(mood)
        ? "#34d399"
        : "#94a3b8";
  return (
    <div
      ref={ref}
      className="relative min-h-[320px] [perspective:900px]"
      onPointerMove={move}
      onPointerLeave={() => setTilt({ x: 0, y: 0, gx: 50, gy: 30, on: false })}
    >
      <div
        className="absolute inset-0 overflow-hidden [transform-style:preserve-3d]"
        style={{
          transform: `rotateX(${tilt.x}deg) rotateY(${tilt.y}deg)`,
          transition: tilt.on
            ? "transform 0.08s linear"
            : "transform 0.6s cubic-bezier(0.22,1,0.36,1)",
        }}
      >
        {m.avatar ? (
          <img
            src={m.avatar}
            alt={m.name}
            className="absolute inset-0 h-full w-full scale-110 object-cover object-top"
            style={{
              transform: `scale(1.1) translate(${-tilt.y * 0.6}px, ${tilt.x * 0.6}px)`,
              transition: tilt.on ? "transform 0.08s linear" : "transform 0.6s ease-out",
            }}
          />
        ) : (
          <div
            className="absolute inset-0 grid place-items-center"
            style={{
              background: `radial-gradient(120% 90% at 50% 20%, color-mix(in oklab, ${m.color} 45%, #0b0d12), #0b0d12 75%)`,
            }}
          >
            <div className="blueprint absolute inset-0 opacity-40" />
            <Avatar c={m} size={180} className="relative" />
          </div>
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-[oklch(0.12_0.01_255)] via-transparent to-transparent" />
        <div className="absolute inset-0 bg-gradient-to-r from-transparent to-[oklch(0.12_0.01_255/0.8)]" />
        {/* Light catching the card as it turns */}
        <div
          className="pointer-events-none absolute inset-0 mix-blend-soft-light transition-opacity duration-300"
          style={{
            opacity: tilt.on ? 0.9 : 0,
            background: `radial-gradient(circle at ${tilt.gx}% ${tilt.gy}%, rgba(255,255,255,0.55), transparent 55%)`,
          }}
        />
        {/* Mood light along the bottom edge */}
        <div
          className="pointer-events-none absolute inset-x-0 bottom-0 h-24 opacity-40"
          style={{ background: `linear-gradient(to top, ${tone}55, transparent)` }}
        />
        <div
          className="absolute bottom-4 left-5"
          style={{ transform: "translateZ(40px)", transformStyle: "preserve-3d" }}
        >
          <div className="hud-label text-[0.72rem] text-gold-soft">Dossier · {m.role}</div>
          <div className="font-display text-5xl leading-none text-ivory drop-shadow-[0_6px_18px_rgba(0,0,0,0.6)]">
            {m.name}
          </div>
        </div>
      </div>
    </div>
  );
}

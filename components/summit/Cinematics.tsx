import {
  ArrowRight,
  Building2,
  ChevronDown,
  Coffee,
  Flag,
  GraduationCap,
  Lock,
  Mountain as MountainIcon,
  Play,
  Rocket,
  RotateCcw,
  Target,
  Timer,
  UserRound,
  Users,
  Volume2,
} from "lucide-react";
import { loadGame } from "@/components/summit/storage";
import Link from "next/link";
import { useEffect, useState } from "react";

import { ContourField } from "@/components/summit/ContourField";
import {
  chapterOf,
  fmtDuration,
  W,
  weatherOf,
} from "@/engine/summit/engine";
import { sound } from "@/components/summit/sound";
import type { GameState, WorldId } from "@/engine/summit/types";
import { CAMP_ALTITUDE, CAPABILITIES, type World } from "@/engine/summit/world";
import { WORLD_LIST } from "@/engine/summit/worlds";
import { cn } from "@/lib/utils";

import { Glossed } from "./Glossed";
import { DeltaChips, HudButton, Ornament, useWorld } from "./meta";
import { LeaderTag, SecretBriefings } from "./Crew";
import { PlanReveal } from "./Plan";
import { FocusChips, SkillsToday } from "./Skills";
import { WorldScene } from "./WorldScene";

function startAudio() {
  // Unlocks Web Audio on this click; the world's soundscape starts once the mission does.
  sound().play("open");
}

/** Why play this mission and what it builds: one line up front, the detail on request. */
function LearnMore({ w }: { w: World }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="mt-3 rounded-lg border border-white/10 bg-black/20 p-3">
      <div className="eyebrow mb-1 flex items-center gap-1.5 text-gold-soft">
        <GraduationCap className="h-3.5 w-3.5" /> Why play this
      </div>
      <p className="text-[0.84rem] leading-snug text-ivory/90">{w.learning.why}</p>
      {open && (
        <div className="mt-3 space-y-3 animate-fade-in">
          <div>
            <div className="eyebrow mb-1.5 text-gold-soft">What you'll practise</div>
            <ol className="space-y-2">
              {w.learning.youWillPractise.map((line, i) => (
                <li key={i} className="text-[0.82rem] leading-snug">
                  <span className="font-mono text-[0.72rem] text-gold">Day {i + 1}</span>
                  <span className="ml-2 text-ivory/85">{line}</span>
                  {w.chapters[i] && (
                    <span className="mt-0.5 block text-[0.74rem] text-muted-foreground">
                      Skills: {w.chapters[i].focus.map((c) => CAPABILITIES[c].label).join(" · ")}
                    </span>
                  )}
                </li>
              ))}
            </ol>
          </div>
          <div>
            <div className="eyebrow mb-1 text-gold-soft">How it connects to your work</div>
            <p className="text-[0.82rem] leading-relaxed text-ivory/80">{w.learning.atWork}</p>
          </div>
        </div>
      )}
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="mt-2 flex items-center gap-1 text-[0.8rem] font-semibold text-gold hover:text-gold-soft"
      >
        {open ? "Show less" : "Read more"}
        <ChevronDown className={cn("h-3.5 w-3.5 transition-transform", open && "rotate-180")} />
      </button>
    </div>
  );
}

const WORLD_ICON = { workplace: Building2, expedition: MountainIcon, space: Rocket } as const;

/** Mission library: pick a world. Each has one goal a player can repeat back. */
/** The line under each game's title on its title screen. */
const TAGLINE: Partial<Record<WorldId, string>> = {
  expedition:
    "One mountain, five days, five climbers. A single goal, and a team that remembers how you got there.",
  space:
    "One damaged ship, five days, four crew who each know something you don't. Bring them home.",
};

export function TitleScreen({
  world,
  hasSave,
  onNew,
  onResume,
  onProfile,
}: {
  world: WorldId;
  hasSave: boolean;
  onNew: (world: WorldId, crewMode?: boolean) => void;
  onResume: () => void;
  onProfile: () => void;
}) {
  const [save, setSave] = useState<GameState | null>(null);
  useEffect(() => setSave(hasSave ? loadGame(world) : null), [hasSave, world]);
  const home = W({ world });
  const live = save && save.phase !== "debrief" ? save : null;

  return (
    <div className="relative min-h-screen w-full overflow-x-hidden bg-background">
      <ContourField />
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_50%_0%,oklch(0.3_0.03_80/0.35),transparent_60%)]" />

      <div className="relative z-10 mx-auto flex min-h-screen max-w-6xl flex-col px-6 pb-12 pt-[max(9vh,5rem)]">
        <div className="text-center">
          <div className="hud-label animate-fade-in text-[0.82rem] text-gold-soft">
            MultipliersKraft · Mission control for future leaders
          </div>
          <h1 className="animate-title mt-3 font-display text-6xl text-ivory sm:text-7xl">
            {home.title}
          </h1>
          <p
            className="animate-fade-in mx-auto mt-3 max-w-2xl font-display text-xl text-ivory/70"
            style={{ animationDelay: "1s" }}
          >
            {TAGLINE[world] ?? home.subtitle}
          </p>
        </div>

        <div className="mx-auto mt-12 grid w-full max-w-xl gap-5">
          {WORLD_LIST.filter((w) => w.id === world).map((w, i) => {
            const Icon = WORLD_ICON[w.id];
            const mine = live?.world === w.id ? live : null;
            return (
              <div
                key={w.id}
                className="hud-panel animate-rise-in group flex flex-col rounded-2xl p-6 transition-transform hover:-translate-y-1"
                style={{ animationDelay: `${1.2 + i * 0.15}s` }}
              >
                <div className="flex items-center justify-between">
                  <span className="hud-medallion grid h-12 w-12 place-items-center text-gold">
                    <Icon className="h-5 w-5" />
                  </span>
                  <span className="text-[0.84rem] text-muted-foreground">{w.duration}</span>
                </div>
                <div className="hud-label mt-5 text-[0.75rem] text-gold-soft">{w.kind}</div>
                <h2 className="mt-1 font-display text-3xl leading-tight text-ivory">{w.title}</h2>
                <p className="mt-1 text-sm text-ivory/70">{w.subtitle}</p>

                <div className="mt-4 rounded-lg border border-gold/30 bg-gold/5 p-3">
                  <div className="eyebrow mb-1 flex items-center gap-1.5 text-gold-soft">
                    <Flag className="h-3 w-3" /> Your goal
                  </div>
                  <p className="text-[0.82rem] leading-snug text-ivory">{w.goal}</p>
                </div>
                <p className="mt-3 text-[0.86rem] leading-relaxed text-muted-foreground">
                  {w.pitch}
                </p>
                <LearnMore w={w} />

                <div className="mt-auto flex flex-wrap gap-2 pt-5">
                  {mine && (
                    <HudButton
                      sound={null}
                      onClick={() => {
                        startAudio();
                        onResume();
                      }}
                      className="flex items-center gap-2 rounded-full border border-gold bg-gold/90 px-5 py-2.5 text-background hover:bg-gold"
                    >
                      <Play className="h-4 w-4" />
                      <span className="text-left">
                        <span className="hud-label block text-xs font-semibold">Continue</span>
                        <span className="block font-mono text-[0.7rem]">
                          {chapterOf(mine).day} · {fmtDuration(mine.activeMs)}
                        </span>
                      </span>
                    </HudButton>
                  )}
                  <HudButton
                    sound={null}
                    onClick={() => {
                      startAudio();
                      onNew(w.id);
                    }}
                    className={cn(
                      "flex items-center gap-2 rounded-full px-5 py-2.5",
                      mine
                        ? "hud-panel text-ivory/80 hover:text-ivory"
                        : "border border-gold bg-gold/90 text-background hover:bg-gold",
                    )}
                    title={live && !mine ? `Replaces your saved ${W(live).title} run` : undefined}
                  >
                    <Icon className="h-4 w-4" />
                    <span className="hud-label text-xs font-semibold">
                      {mine ? "Start over" : "Start mission"}
                    </span>
                  </HudButton>
                  <HudButton
                    sound={null}
                    data-crew-start={w.id}
                    onClick={() => {
                      startAudio();
                      onNew(w.id, true);
                    }}
                    className="hud-panel flex items-center gap-2 rounded-full px-5 py-2.5 text-ivory/85 hover:text-ivory"
                    title="2 or more players in the same room, one screen. Leadership rotates each day."
                  >
                    <Users className="h-4 w-4" />
                    <span className="hud-label text-xs font-semibold">Play as a crew</span>
                  </HudButton>
                </div>
                {live && !mine && (
                  <p className="mt-2 text-[0.75rem] text-muted-foreground">
                    Starting replaces your saved {W(live).title} run.
                  </p>
                )}
              </div>
            );
          })}
        </div>

        <div className="mt-6 text-center">
          <Link href="/" className="hud-label text-xs text-gold-soft hover:underline">
            ← All MultipliersKraft leadership games
          </Link>
        </div>

        <div className="mt-10 flex flex-wrap items-center justify-center gap-4">
          <HudButton
            onClick={onProfile}
            className="hud-panel flex items-center gap-2 rounded-full px-5 py-2.5 text-ivory/80 hover:text-ivory"
          >
            <UserRound className="h-4 w-4" />
            <span className="hud-label text-xs">Your profile</span>
          </HudButton>
          <span className="flex items-center gap-4 text-[0.84rem] text-muted-foreground">
            <span>Autosaves every decision</span>
            <span className="flex items-center gap-1.5">
              <Volume2 className="h-3 w-3" /> Best with sound
            </span>
          </span>
        </div>
      </div>
    </div>
  );
}

export function GoalBanner({ className }: { className?: string }) {
  const w = useWorld();
  return (
    <div className={cn("flex items-start gap-2", className)}>
      <Flag className="mt-0.5 h-3.5 w-3.5 shrink-0 text-gold" />
      <p className="text-[0.8rem] leading-snug text-ivory/90">
        <span className="hud-label mr-1.5 text-[0.72rem] text-gold-soft">Goal</span>
        {w.goal}
      </p>
    </div>
  );
}

export function ChapterIntro({ s, onBegin }: { s: GameState; onBegin: () => void }) {
  const ch = chapterOf(s);
  const w = useWorld();
  const yesterday = s.journal?.find((j) => j.chapter === ch.index - 1 && j.commitment);
  const overnight = s.overnight?.[ch.index] ?? [];
  const [briefs, setBriefs] = useState(false);
  const [briefed, setBriefed] = useState(false);
  if (briefs)
    return (
      <SecretBriefings
        s={s}
        onClose={() => {
          setBriefs(false);
          setBriefed(true);
        }}
      />
    );
  return (
    <div className="relative h-screen w-full overflow-hidden bg-background">
      <WorldScene
        level={s.camp}
        progress={0.05}
        pressure={ch.weather}
        cinematic
        showLabels={false}
        className="absolute inset-0 h-full w-full"
      />
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-background via-background/85 to-transparent" />

      <div className="relative z-10 flex h-full max-w-2xl flex-col justify-center overflow-y-auto px-8 pb-10 pt-20 sm:px-14">
        <div className="hud-label animate-fade-in text-[0.82rem] text-gold-soft">
          {w.title} · {ch.day.split(" · ")[0]} of {w.chapters.length}
        </div>
        <h1 className="animate-rise-in mt-3 font-display text-6xl leading-none text-ivory">
          {ch.title}
        </h1>
        <p
          className="animate-rise-in mt-4 max-w-xl font-display text-2xl leading-snug text-gold-soft"
          style={{ animationDelay: "0.3s" }}
        >
          <Glossed text={ch.stakes} />
        </p>

        <WeekTrack current={ch.index} />

        {s.crew && (
          <div
            className="animate-rise-in mt-5 flex flex-wrap items-center gap-3"
            style={{ animationDelay: "0.4s" }}
          >
            <LeaderTag s={s} />
            <HudButton
              data-brief="open"
              onClick={() => setBriefs(true)}
              className="flex items-center gap-1.5 rounded-full border border-white/25 px-3 py-1 text-[0.86rem] text-ivory/85 hover:border-gold/60 hover:text-ivory"
            >
              <Lock className="h-3.5 w-3.5" />
              {briefed ? "Private briefs read. Read again" : "Crew: read your private briefs"}
            </HudButton>
          </div>
        )}

        {overnight.length > 0 && (
          <div className="animate-rise-in mt-5" style={{ animationDelay: "0.45s" }}>
            <div className="eyebrow mb-2 text-gold-soft">Overnight, because of how you've led</div>
            <ul className="space-y-2">
              {overnight.map((n) => (
                <li
                  key={n.id}
                  className={cn(
                    "rounded-xl border p-3",
                    n.tone === "good"
                      ? "border-rise/35 bg-rise/5"
                      : n.tone === "bad"
                        ? "border-fall/35 bg-fall/5"
                        : "border-amber-300/30 bg-amber-300/5",
                  )}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[0.95rem] font-semibold text-ivory">{n.title}</span>
                    <DeltaChips effects={n.effects} size="xs" />
                  </div>
                  <p className="mt-1 text-[0.88rem] leading-snug text-ivory/85">
                    <Glossed text={n.text} />
                  </p>
                </li>
              ))}
            </ul>
          </div>
        )}

        {yesterday && (
          <div
            className="animate-rise-in mt-6 rounded-xl border border-gold/30 bg-gold/5 p-3"
            style={{ animationDelay: "0.5s" }}
          >
            <div className="eyebrow mb-1 text-gold-soft">Yesterday you committed</div>
            <p className="text-[0.88rem] text-ivory/90">“{yesterday.commitment}”</p>
          </div>
        )}

        <FocusChips chapter={ch} />

        <div
          className="animate-fade-in mt-5 flex items-center gap-2 text-[0.86rem] text-muted-foreground"
          style={{ animationDelay: "0.9s" }}
        >
          <Target className="h-3.5 w-3.5" /> {ch.objectives.length} objectives today · {ch.rounds}{" "}
          scenes, then the {w.crisisRoomName} · details in Mission info
        </div>

        <HudButton
          sound="open"
          onClick={onBegin}
          autoFocus
          className="animate-rise-in mt-7 flex w-fit items-center gap-3 rounded-full border border-gold bg-gold/90 px-7 py-3 text-background hover:bg-gold"
          style={{ animationDelay: "1s" }}
        >
          <span className="hud-label text-sm font-semibold">Begin {ch.day.split(" · ")[0]}</span>
          <ArrowRight className="h-4 w-4" />
        </HudButton>
      </div>
    </div>
  );
}

export function CampReached({ s, onContinue }: { s: GameState; onContinue: () => void }) {
  const ch = chapterOf(s);
  const w = useWorld();
  const [alt, setAlt] = useState(CAMP_ALTITUDE[Math.max(0, s.camp - 1)]);
  const [rest, setRest] = useState<number | null>(null);

  useEffect(() => {
    const target = s.altitude;
    const start = alt;
    const t0 = performance.now();
    let raf = 0;
    const step = (t: number) => {
      const k = Math.min(1, (t - t0) / 1800);
      setAlt(Math.round(start + (target - start) * (1 - Math.pow(1 - k, 3))));
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.altitude]);

  useEffect(() => {
    if (rest === null || rest <= 0) return;
    const id = setTimeout(() => setRest((r) => (r === null ? null : r - 1)), 1000);
    return () => clearTimeout(id);
  }, [rest]);

  const chapterLog = s.log.filter((l) => l.chapter === ch.index);
  const echoes = chapterLog.filter((l) => l.kind === "consequence");
  const met = ch.objectives.filter((o) => s.objectivesMet.includes(o.id));
  const coach = s.inbox.find((m) => m.from === "coach" && m.subject.startsWith("Milestone"));
  const final = Boolean(s.outcome);
  const heading = s.outcome ? w.outcomes[s.outcome].title : `${w.milestoneWord} complete`;
  const shown = w.formatProgress(alt);

  return (
    <div className="relative h-screen w-full overflow-hidden bg-background">
      <WorldScene
        level={s.camp}
        pressure={s.outcome === "retreat" ? 0.9 : weatherOf(s) * 0.6}
        cinematic
        showLabels={false}
        className="absolute inset-0 h-full w-full"
      />
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-l from-background via-background/80 to-transparent" />

      {/* Auto margins centre the column when it fits and let it scroll from the top when it
          doesn't (justify-center would clip the top). The continue bar stays pinned. */}
      <div className="relative z-10 ml-auto flex h-full max-w-xl flex-col overflow-y-auto px-8 pt-20">
        <div
          className={cn(
            "hud-label animate-fade-in mt-auto text-[0.84rem]",
            s.outcome === "retreat" ? "text-fall" : "text-gold-soft",
          )}
        >
          {heading}
        </div>
        <h1 className="animate-rise-in mt-2 font-display text-4xl tracking-wide text-ivory sm:text-5xl">
          {final && s.outcome !== "summit" ? w.stageLabels[s.camp] : ch.camp}
        </h1>
        <div className="hud-num mt-2 text-3xl text-gold">
          {shown.value} <span className="text-base text-gold-soft">{shown.unit}</span>
        </div>
        {final && <p className="mt-2 text-sm text-ivory/75">{w.outcomes[s.outcome!].line}</p>}

        <div className="mt-6 grid grid-cols-3 gap-2">
          {[
            [
              "Decisions",
              chapterLog.filter((l) => l.kind === "decision" || l.kind === "crisis").length,
            ],
            ["Echoes landed", echoes.length],
            ["Objectives", `${met.length}/${ch.objectives.length}`],
          ].map(([k, v]) => (
            <div key={k as string} className="hud-panel rounded-lg p-3 text-center">
              <div className="hud-num text-2xl text-ivory">{v}</div>
              <div className="eyebrow mt-1">{k}</div>
            </div>
          ))}
        </div>

        <PlanReveal s={s} />

        <SkillsToday s={s} />

        {met.length > 0 && (
          <div className="mt-5 space-y-1">
            <Ornament>Objectives met</Ornament>
            {met.map((o) => (
              <div key={o.id} className="flex items-center justify-between text-sm text-ivory/85">
                <span>✓ {o.label}</span>
                <span className="font-mono text-[0.72rem] text-gold-soft">{o.reward}</span>
              </div>
            ))}
          </div>
        )}

        {echoes.length > 0 && (
          <div className="mt-5 space-y-2">
            <Ornament>What came back</Ornament>
            {echoes.slice(0, 3).map((e) => (
              <div key={e.id} className="text-[0.88rem]">
                <span className="text-muted-foreground">{e.causedBy} → </span>
                <span
                  className={
                    e.tone === "bad"
                      ? "text-fall"
                      : e.tone === "warn"
                        ? "text-amber-300"
                        : "text-rise"
                  }
                >
                  {e.title}
                </span>
                <span className="ml-2 inline-block align-middle">
                  <DeltaChips effects={e.effects} size="xs" />
                </span>
              </div>
            ))}
          </div>
        )}

        {coach && (
          <div className="hud-panel mt-5 rounded-xl p-4">
            <div className="eyebrow mb-1 text-gold-soft">Learning Coach</div>
            <p className="whitespace-pre-line text-[0.82rem] leading-relaxed text-ivory/85">
              {coach.body}
            </p>
          </div>
        )}

        <div className="sticky bottom-0 -mx-8 mb-auto mt-6 border-t border-white/10 bg-background/95 px-8 pb-6 pt-4 backdrop-blur-md">
          <div className="eyebrow mb-2 text-gold-soft">
            {final
              ? "Next: a short reflection, then your debrief"
              : `Next: a short reflection, then ${w.chapters[ch.index + 1]?.day.split(" · ")[0] ?? "the next day"}`}
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <HudButton
              sound="open"
              onClick={onContinue}
              className="animate-glow flex items-center gap-3 rounded-full border border-gold bg-gold/90 px-6 py-3 text-background hover:bg-gold"
            >
              <span className="hud-label text-sm font-semibold">Continue</span>
              <ArrowRight className="h-4 w-4" />
            </HudButton>
            {!final && (
              <HudButton
                onClick={() => setRest(rest === null ? 600 : null)}
                className="hud-panel flex items-center gap-2 rounded-full px-4 py-3 text-ivory/80 hover:text-ivory"
                title="The programme builds in rest between chapters. Progress is saved."
              >
                {rest === null ? (
                  <Coffee className="h-4 w-4" />
                ) : (
                  <Timer className="h-4 w-4 text-gold" />
                )}
                <span className="hud-label text-xs">
                  {rest === null
                    ? "Take a 10-min break"
                    : rest > 0
                      ? `Break ${Math.floor(rest / 60)}:${String(rest % 60).padStart(2, "0")}`
                      : "Rested — ready"}
                </span>
              </HudButton>
            )}
          </div>
          {!final && (
            <p className="mt-3 text-[0.78rem] text-muted-foreground">
              Progress is saved. You can close the tab and resume from here.
            </p>
          )}
          {final && (
            <p className="mt-3 flex items-center gap-1.5 text-[0.78rem] text-muted-foreground">
              <RotateCcw className="h-3 w-3" /> Total time in the mission: {fmtDuration(s.activeMs)}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

/** Where today sits in the five-day week: past days gold, today pulsing, the rest ahead. */
export function WeekTrack({ current }: { current: number }) {
  const w = useWorld();
  return (
    <div className="animate-rise-in relative mt-6" style={{ animationDelay: "0.3s" }}>
      <svg
        viewBox="0 0 1000 12"
        preserveAspectRatio="none"
        className="absolute left-[10%] top-[13px] h-3 w-[80%]"
        aria-hidden
      >
        <path d="M0 6 L1000 6" stroke="#e9e4d8" strokeOpacity="0.15" strokeWidth="2" fill="none" />
        <path
          d={`M0 6 L${(current / Math.max(1, w.chapters.length - 1)) * 1000} 6`}
          stroke="var(--gold)"
          strokeWidth="2"
          fill="none"
          pathLength={1}
          className="animate-draw"
          style={{ animationDelay: "0.6s" }}
        />
      </svg>
      <div className="relative grid grid-cols-5">
        {w.chapters.map((c, n) => (
          <div key={c.index} className="flex flex-col items-center text-center">
            <span className="relative grid h-8 w-8 place-items-center">
              {n === current && (
                <span className="animate-ring absolute inset-0 rotate-45 border border-gold" />
              )}
              <span
                className={cn(
                  "h-4 w-4 rotate-45 border-2",
                  n < current
                    ? "border-gold bg-gold"
                    : n === current
                      ? "border-gold bg-gold/30"
                      : "border-white/25 bg-background",
                )}
              />
            </span>
            <span
              className={cn(
                "mt-1 font-mono text-[0.7rem] uppercase tracking-wide",
                n === current ? "text-gold" : "text-muted-foreground",
              )}
            >
              {c.day.split(" · ")[0]}
            </span>
            <span
              className={cn(
                "text-[0.8rem] leading-tight",
                n === current ? "text-ivory" : "text-muted-foreground/70",
              )}
            >
              {c.title}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

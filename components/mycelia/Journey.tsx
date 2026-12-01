import {
  ArrowRight,
  BarChart3,
  BookOpen,
  Compass,
  Check,
  Handshake,
  Heart,
  Lock,
  Play,
  Radio,
  Search,
  Sprout,
  Star,
  Sun,
  type LucideIcon,
} from "lucide-react";

import { loadPlayer } from "@/lib/game/player";
import { cn } from "@/lib/utils";

import { ReportButton } from "./Coach";
import { Segments } from "./hud";
import { PERKS } from "./perks";
import { C } from "./palette";
import { LEVEL_INFO } from "./profiles";
import { BADGES, LEVELS, badgesOf, type Run } from "./run";
import { SPORE_LOG } from "@/engine/grove/content";
import { Eyebrow, panel, serif } from "./ui";

/** Each badge's emblem and colour. */
export const BADGE_ART: Record<string, { icon: LucideIcon; color: string }> = {
  "Safe Soil": { icon: Sprout, color: "#7cc46a" },
  "Clear Signal": { icon: Radio, color: "#8A6BBE" },
  "Knot Untangler": { icon: Handshake, color: "#E86A5A" },
  "Spore Detective": { icon: Search, color: "#7fd1c7" },
  "Heartwood Guardian": { icon: Sun, color: "#F2B84B" },
};

/** A badge as a glowing hexagon; a locked one is a dim hexagon with a padlock. */
export function BadgeHex({
  id,
  earned,
  size = 72,
}: {
  id: string;
  earned: boolean;
  size?: number;
}) {
  const art = BADGE_ART[id];
  const Icon = earned ? art.icon : Lock;
  const color = earned ? art.color : "rgba(255,255,255,0.25)";
  return (
    <span className="relative grid place-items-center" style={{ width: size, height: size }}>
      <svg viewBox="0 0 100 100" className="absolute inset-0 h-full w-full" aria-hidden>
        <polygon
          points="50,4 91,27 91,73 50,96 9,73 9,27"
          fill={earned ? `${art.color}33` : "rgba(255,255,255,0.04)"}
          stroke={color}
          strokeWidth="4"
          style={earned ? { filter: `drop-shadow(0 0 8px ${art.color}99)` } : undefined}
        />
      </svg>
      <Icon className="relative" style={{ color, width: size * 0.38, height: size * 0.38 }} />
    </span>
  );
}

/** How a mushroom sees you, from its trust. */
export const bondOf = (t: number) =>
  t >= 0.95
    ? "Close Friend"
    : t >= 0.8
      ? "Trusted"
      : t >= 0.55
        ? "Respected"
        : t >= 0.35
          ? "Wary"
          : "Distant";

/**
 * The whole run at a glance: the path through the five levels, what you've gathered, the
 * badges, and what's next.
 */
export function ProgressPage({
  run,
  onClose,
}: {
  run: Run | null | undefined;
  onClose: () => void;
}) {
  const done = run?.results.length ?? 0;
  const healed = Math.round((done / 5) * 100);
  const earned = run ? badgesOf(run) : [];
  const trusted = run ? Object.values(run.trust).filter((t) => t >= 0.8).length : 0;
  const next = LEVELS.find((l) => l.n === run?.level);
  return (
    <div
      className="absolute inset-0 z-40 overflow-y-auto"
      style={{
        color: C.ivory,
        background:
          "radial-gradient(ellipse at 50% 35%, rgba(242,184,75,0.08), transparent 60%), linear-gradient(180deg, rgba(5,18,16,0.95), rgba(6,20,18,0.97))",
      }}
      role="dialog"
      aria-label="Your progress"
    >
      <div className="mx-auto max-w-7xl px-5 py-6 sm:px-8">
        <div className="flex flex-wrap items-start justify-between gap-6">
          <div className="max-w-2xl">
            <Eyebrow>Your journey</Eyebrow>
            <h1 className="mt-1 text-4xl leading-tight sm:text-5xl" style={serif}>
              The Path to the Heartwood
            </h1>
            <p className="mt-2 text-lg leading-snug text-white/85">
              Five journeys. One forest. Lead with trust, learn together, and awaken the Heartwood.
            </p>
            {run && done > 0 && <ReportButton run={run} name={loadPlayer()?.name ?? "Player"} />}
          </div>
          <div className={cn(panel, "flex items-center gap-5 px-5 py-4")}>
            <div className="w-56">
              <div className="flex items-center gap-2 text-xl" style={serif}>
                <Sprout className="h-5 w-5" style={{ color: "#7cc46a" }} /> Forest Restoration
              </div>
              <div className="mt-3">
                <Segments done={done} total={5} />
              </div>
              <div className="mt-2 text-[0.85rem] text-white/70">{done} / 5 Levels Complete</div>
            </div>
            <Ring value={done / 5} label={`${healed}%`} sub="Forest Healed" />
          </div>
        </div>

        {/* The path: five stops joined by a glowing root. */}
        <div className="relative mt-10">
          <svg
            viewBox="0 0 1000 60"
            preserveAspectRatio="none"
            className="absolute inset-x-[8%] top-0 hidden h-12 w-[84%] md:block"
            aria-hidden
          >
            <path
              d="M0 40 C120 0 200 60 300 30 S500 0 600 35 S800 60 1000 25"
              fill="none"
              stroke="rgba(255,255,255,0.15)"
              strokeWidth="3"
              strokeDasharray="2 10"
              strokeLinecap="round"
            />
            <path
              d="M0 40 C120 0 200 60 300 30 S500 0 600 35 S800 60 1000 25"
              fill="none"
              stroke={C.amber}
              strokeWidth="4"
              strokeLinecap="round"
              pathLength={100}
              strokeDasharray={`${Math.max(4, (done / 4) * 100)} 100`}
              style={{ filter: `drop-shadow(0 0 6px ${C.amber})` }}
            />
          </svg>
          <ol className="relative grid gap-3 pt-14 sm:grid-cols-2 lg:grid-cols-5">
            {LEVELS.map((l) => {
              const r = run?.results.find((x) => x.level === l.n);
              const current = run?.level === l.n;
              return (
                <li
                  key={l.n}
                  className={cn(
                    panel,
                    "px-4 py-3",
                    current && "border-[#7fd1c7]/60 shadow-[0_0_24px_rgba(127,209,199,0.2)]",
                  )}
                >
                  <div className="flex items-center gap-3">
                    <span
                      className="grid h-10 w-10 shrink-0 place-items-center rounded-full border text-lg"
                      style={{
                        ...serif,
                        borderColor: r ? C.amber : current ? "#7fd1c7" : "rgba(255,255,255,0.3)",
                        color: r ? C.amber : current ? "#7fd1c7" : "rgba(255,255,255,0.6)",
                      }}
                    >
                      {l.n}
                    </span>
                    <div>
                      <div
                        className={cn("text-lg leading-tight", !r && !current && "text-white/75")}
                        style={serif}
                      >
                        {l.name}
                      </div>
                      <div className="text-[0.8rem] text-white/55">{l.skill}</div>
                    </div>
                  </div>
                  <div className="mt-3 border-t border-white/10 pt-3 text-[0.85rem]">
                    {r ? (
                      <span
                        className="flex items-center gap-2 rounded-full px-3 py-1.5 font-semibold text-[#0B2B2B]"
                        style={{ background: r.won ? "#7fd1a3" : C.coral }}
                      >
                        <Check className="h-4 w-4" strokeWidth={3} />
                        {r.won ? "Completed" : "Played"}
                      </span>
                    ) : current ? (
                      <span className="flex items-center gap-2">
                        <span
                          className="grid h-6 w-6 place-items-center rounded-full"
                          style={{ background: C.amber }}
                        >
                          <Play className="h-3 w-3 fill-[#0B2B2B] text-[#0B2B2B]" />
                        </span>
                        Up next
                      </span>
                    ) : (
                      <span className="flex items-center gap-2 text-white/60">
                        <Lock className="h-4 w-4" />
                        <span>
                          Locked
                          <span className="block text-[0.75rem]">
                            Complete Level {l.n - 1} to unlock
                          </span>
                        </span>
                      </span>
                    )}
                  </div>
                </li>
              );
            })}
          </ol>
        </div>

        <div className="mt-6 grid gap-4 lg:grid-cols-[1fr_1.7fr_1fr]">
          <section className={cn(panel, "p-5")}>
            <h2 className="flex items-center gap-2.5 text-xl" style={serif}>
              <BarChart3 className="h-6 w-6" style={{ color: C.amber }} /> Your Progress
            </h2>
            <ul className="mt-3 divide-y divide-white/10 text-[0.92rem]">
              <StatRow
                icon={<Sprout className="h-4 w-4 text-[#7cc46a]" />}
                k="Levels Completed"
                v={`${done} / 5`}
              />
              <StatRow
                icon={<Heart className="h-4 w-4 fill-[#E86A5A] text-[#E86A5A]" />}
                k="Mushrooms who trust you"
                v={`${trusted} / 5`}
              />
              <StatRow
                icon={<BookOpen className="h-4 w-4 text-[#F2B84B]" />}
                k="Clues Collected"
                v={`${run?.clues.length ?? 0} / 5`}
              />
              <StatRow
                icon={<Star className="h-4 w-4 fill-[#F2B84B] text-[#F2B84B]" />}
                k="Leadership Badges"
                v={`${earned.length} / 5`}
              />
              <StatRow
                icon={<Compass className="h-4 w-4 text-[#8fd8ff]" />}
                k="Hidden finds"
                v={`${run?.perks?.length ?? 0} / ${PERKS.length}`}
              />
            </ul>
          </section>

          <section className={cn(panel, "p-5")}>
            <h2 className="flex items-center gap-2.5 text-xl" style={serif}>
              <Star className="h-6 w-6 fill-[#F2B84B] text-[#F2B84B]" /> Leadership Badges
            </h2>
            <ul className="mt-4 grid grid-cols-3 gap-2 sm:grid-cols-5">
              {BADGES.map((b) => {
                const got = earned.includes(b.id);
                return (
                  <li
                    key={b.id}
                    title={b.how}
                    className="flex flex-col items-center rounded-xl border border-white/10 bg-white/[0.03] px-2 py-3 text-center"
                  >
                    <BadgeHex id={b.id} earned={got} />
                    <span
                      className={cn("mt-2 text-[0.82rem] leading-tight", !got && "text-white/55")}
                    >
                      {b.id}
                    </span>
                  </li>
                );
              })}
            </ul>
          </section>

          <section className={cn(panel, "flex flex-col p-5")}>
            {next ? (
              <>
                <div className="flex items-center gap-3">
                  <span
                    className="grid h-10 w-10 place-items-center rounded-full border-2 text-lg"
                    style={{ ...serif, borderColor: C.amber, color: C.amber }}
                  >
                    {next.n}
                  </span>
                  <span className="text-xl" style={serif}>
                    Next Level
                  </span>
                </div>
                <div
                  className="mt-3 h-24 rounded-xl border border-white/10"
                  style={{
                    background: `radial-gradient(ellipse at 50% 85%, ${LEVEL_INFO[next.n].tint[1]}aa 0%, transparent 60%), linear-gradient(180deg, ${LEVEL_INFO[next.n].tint[0]}, #06120f)`,
                  }}
                />
                <div className="mt-3 text-xl leading-tight" style={serif}>
                  {next.name}
                </div>
                <div className="text-[0.85rem] text-white/60">{next.skill}</div>
                <p className="mt-1.5 flex-1 text-[0.88rem] text-white/80">
                  {LEVEL_INFO[next.n].tagline}
                </p>
              </>
            ) : (
              <p className="flex-1 text-white/80">Every level is done. The Heartwood remembers.</p>
            )}
            <button
              type="button"
              onClick={onClose}
              className="mt-4 flex items-center justify-center gap-4 rounded-full px-6 py-3 text-lg text-[#0B2B2B] shadow-[0_0_30px_rgba(242,184,75,0.4)] transition-transform hover:-translate-y-0.5"
              style={{ ...serif, background: `linear-gradient(180deg, #ffd98a, ${C.amber})` }}
            >
              Continue Journey <ArrowRight className="h-5 w-5" />
            </button>
          </section>
        </div>
        {run && done > 0 && <JournalList run={run} className="mt-4" />}
      </div>
    </div>
  );
}

/**
 * The player's own journal: what they wrote in the Spore Log after each level, under the question
 * they were asked. Shown on the Progress page, on the final screen and in the report.
 */
export function JournalList({ run, className }: { run: Run; className?: string }) {
  const played = LEVELS.filter((l) => run.results.some((r) => r.level === l.n));
  const written = run.results.filter((r) => r.reflection).length;
  return (
    <section className={cn(panel, "p-5", className)}>
      <h2 className="flex items-center justify-between gap-2.5 text-xl" style={serif}>
        <span className="flex items-center gap-2.5">
          <BookOpen className="h-6 w-6" style={{ color: C.amber }} /> Your Journal
        </span>
        <span className="text-[0.85rem] tabular-nums text-white/55">
          {written} of {played.length} written
        </span>
      </h2>
      <p className="mt-1 text-[0.82rem] text-white/55">
        What you wrote in the Spore Log after each level. Your facilitator can read it too, and your report is
        built from it.
      </p>
      <ol className="mt-3 grid gap-2 md:grid-cols-2">
        {played.map((l) => {
          const r = run.results.find((x) => x.level === l.n)!;
          return (
            <li key={l.n} className="rounded-xl border border-white/10 bg-white/[0.03] px-3.5 py-3">
              <div className="text-[0.72rem] font-semibold uppercase tracking-wide text-[#F2B84B]/85">
                Level {l.n} · {l.name}
              </div>
              <div className="mt-0.5 text-[0.88rem] font-semibold leading-snug">{SPORE_LOG[l.n].question}</div>
              {r.reflection ? (
                <p
                  className="mt-1.5 whitespace-pre-line text-[1.05rem] leading-snug text-white/85"
                  style={{ fontFamily: "Caveat, 'Segoe Print', cursive" }}
                >
                  “{r.reflection}”
                </p>
              ) : (
                <p className="mt-1.5 text-[0.82rem] italic text-white/40">Nothing written for this level.</p>
              )}
            </li>
          );
        })}
      </ol>
    </section>
  );
}

const StatRow = ({ icon, k, v }: { icon: React.ReactNode; k: string; v: string }) => (
  <li className="flex items-center gap-3 py-2.5">
    {icon}
    <span className="flex-1">{k}</span>
    <span className="font-semibold tabular-nums">{v}</span>
  </li>
);

/** A round gauge with a number in the middle. */
export function Ring({
  value,
  label,
  sub,
  size = 112,
  color = "#7fd1a3",
}: {
  value: number;
  label: string;
  sub: string;
  size?: number;
  color?: string;
}) {
  const r = 44;
  const len = 2 * Math.PI * r;
  return (
    <div
      className="relative grid shrink-0 place-items-center"
      style={{ width: size, height: size }}
    >
      <svg viewBox="0 0 100 100" className="absolute inset-0 -rotate-90" aria-hidden>
        <circle
          cx="50"
          cy="50"
          r={r}
          fill="rgba(5,18,16,0.6)"
          stroke="rgba(255,255,255,0.1)"
          strokeWidth="5"
        />
        <circle
          cx="50"
          cy="50"
          r={r}
          fill="none"
          stroke={color}
          strokeWidth="5"
          strokeLinecap="round"
          strokeDasharray={`${len * Math.max(0.02, value)} ${len}`}
          style={{ filter: `drop-shadow(0 0 4px ${color})` }}
        />
      </svg>
      <div className="relative text-center leading-tight">
        <div className="text-2xl" style={serif}>
          {label}
        </div>
        <div className="text-[0.7rem] text-white/70">{sub}</div>
      </div>
    </div>
  );
}

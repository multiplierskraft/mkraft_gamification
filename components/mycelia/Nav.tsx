import {
  ArrowLeft,
  Award,
  Check,
  Home,
  Leaf,
  Lock,
  Settings,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useContext, useSyncExternalStore, type ReactNode } from "react";

import { BrandMark } from "@/components/Brand";
import { cn } from "@/lib/utils";

import { cue, forest, useAudioSettings } from "./audio";
import { InLevelContext } from "./back";
import { CAST } from "./cast";
import { Bar } from "./hud";
import { BadgeHex, ProgressPage } from "./Journey";
import { useBlight } from "./Blight";
import { forestOf } from "@/engine/grove/forest";
import { badgeStore } from "./ui";
import { castRules } from "./level1";
import { C } from "./palette";
import { Portrait } from "./Portraits";
import { LEVEL_INFO, PROFILES, RANKS } from "./profiles";
import { Standings } from "./Standings";
import { StorySlides } from "./Story";
import { HeartChip } from "./GloomWorld";
import { BADGES, KIND_LABEL, LEVELS, badgesOf, groveScore, type Run } from "./run";
import { Eyebrow, panel, serif } from "./ui";

export type Tab = "story" | "characters" | "learn" | "progress" | "leaderboard" | "settings";

const TABS: [Tab | null, string][] = [
  [null, "Play"],
  ["story", "Story"],
  ["characters", "Characters"],
  ["learn", "Learn"],
  ["progress", "Progress"],
  ["leaderboard", "Leaderboard"],
  ["settings", "Settings"],
];

const trusted = (run: Run | null | undefined) =>
  run ? Object.values(run.trust).filter((t) => t >= 0.8).length : 0;

export function Logo() {
  return (
    <div className="flex items-center gap-2 leading-none">
      <BrandMark className="h-8 w-8" />
      <span className="h-7 w-px bg-white/15" aria-hidden />
      <svg viewBox="0 0 24 24" className="h-7 w-7" aria-hidden>
        <path d="M12 22 V11" stroke={C.moss} strokeWidth="2" strokeLinecap="round" />
        <path d="M12 12 C5 12 4 6 5 3 C9 3 12 6 12 12Z" fill="#7cc46a" />
        <path d="M12 10 C17 10 20 6 19 2 C15 2 12 5 12 10Z" fill={C.amber} />
      </svg>
      <div>
        <div
          className="whitespace-nowrap text-[1.4rem] tracking-tight"
          style={{ ...serif, color: "#f6e6bf" }}
        >
          Tree of Life
        </div>
        <div className="mt-0.5 whitespace-nowrap text-[0.52rem] font-semibold uppercase tracking-[0.32em] text-[#F2B84B]/90">
          The Trust Grove
        </div>
      </div>
    </div>
  );
}

/** Where the logo is hidden (narrow screens): the brand mark alone. */
export const SmallBrand = () => <BrandMark className="h-7 w-7 shrink-0 xl:hidden" />;

/** Across the top of every grove screen: the game, its sections, and you. */
export function TopNav({
  run,
  tab,
  onTab,
}: {
  run?: Run | null;
  tab: Tab | null;
  onTab: (t: Tab | null) => void;
}) {
  const won = run ? run.results.filter((r) => r.won).length : 0;
  const inLevel = useContext(InLevelContext);
  const router = useRouter();
  // Back closes an open page first, else goes home. In a level there's no way out until it ends.
  const back = () => {
    cue("click");
    if (tab) return onTab(null);
    router.push("/");
  };
  const btn =
    "flex h-9 items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-3 text-sm hover:bg-white/10";
  return (
    <header
      className="relative z-40 flex h-16 shrink-0 items-center gap-4 border-b border-white/10 px-4 sm:px-6"
      style={{ color: C.ivory, background: "linear-gradient(180deg, #071917, #0a221f)" }}
    >
      {(!inLevel || tab) && (
        <div className="flex items-center gap-1.5">
          <button type="button" onClick={back} className={btn} aria-label="Back">
            <ArrowLeft className="h-4 w-4" />
            <span className="hidden sm:inline">Back</span>
          </button>
          {!inLevel && (
            <Link href="/" className={btn} aria-label="Home">
              <Home className="h-4 w-4" />
              <span className="hidden sm:inline">Home</span>
            </Link>
          )}
        </div>
      )}
      {inLevel ? (
        <span className="hidden shrink-0 xl:block">
          <Logo />
        </span>
      ) : (
        <Link href="/" aria-label="Home" className="hidden shrink-0 xl:block">
          <Logo />
        </Link>
      )}
      <SmallBrand />
      <nav className="ml-2 hidden h-full items-stretch lg:flex" aria-label="Game sections">
        {TABS.map(([t, label]) => {
          const on = tab === t;
          return (
            <button
              key={label}
              type="button"
              onClick={() => {
                cue("open");
                onTab(t);
              }}
              aria-current={on ? "page" : undefined}
              className={cn(
                "relative whitespace-nowrap px-2.5 text-[0.95rem] transition-colors xl:px-3.5",
                on ? "text-[#F2B84B]" : "text-white/75 hover:text-white",
              )}
            >
              {label}
              {on && (
                <span className="absolute inset-x-3 bottom-0 h-[3px] rounded-full bg-[#F2B84B]" />
              )}
            </button>
          );
        })}
      </nav>
      <div className="ml-auto flex items-center gap-2">
        {run && <BadgeChip run={run} onOpen={() => onTab("progress")} />}
        {run && <ForestChip run={run} />}
        {run && <HeartChip run={run} />}
        <div className="flex items-center gap-2.5 rounded-full border border-white/10 bg-white/5 p-1 2xl:pr-4">
          <Portrait id="elder" size={36} />
          <div className="hidden whitespace-nowrap leading-tight 2xl:block">
            <div className="text-[0.9rem] font-semibold">The Elder</div>
            <div className="text-[0.72rem] text-white/55">{RANKS[won]}</div>
          </div>
        </div>
        <div
          className="flex items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-3 py-2 text-sm font-semibold tabular-nums"
          title="Mushrooms who trust you"
        >
          <Leaf className="h-4 w-4" style={{ color: C.amber }} /> {trusted(run)}
        </div>
        <MuteButton />
        <button
          type="button"
          onClick={() => onTab(tab === "settings" ? null : "settings")}
          className="grid h-9 w-9 place-items-center rounded-full border border-white/10 bg-white/5 hover:bg-white/10"
          aria-label="Settings"
        >
          <Settings className="h-[18px] w-[18px]" />
        </button>
      </div>
    </header>
  );
}

/** Badges earned so far, in the top bar: lit hexagons, updated the moment one is won. */
function BadgeChip({ run, onOpen }: { run: Run; onOpen: () => void }) {
  const fresh = useSyncExternalStore(badgeStore.subscribe, badgeStore.get, badgeStore.get);
  const earned = new Set([...badgesOf(run), ...fresh]);
  return (
    <button
      type="button"
      onClick={onOpen}
      className="hidden items-center gap-1 rounded-full border border-white/10 bg-white/5 px-2.5 py-1 md:flex"
      title={earned.size ? `Badges: ${[...earned].join(", ")}` : "No badges yet"}
      aria-label={`${earned.size} of ${BADGES.length} badges earned`}
    >
      <Award className="h-4 w-4" style={{ color: C.amber }} />
      {BADGES.map((b) => (
        <span key={b.id} className={cn("transition-opacity", earned.has(b.id) ? "opacity-100" : "hidden opacity-30 2xl:inline")}>
          <BadgeHex id={b.id} earned={earned.has(b.id)} size={22} />
        </span>
      ))}
      <span className="ml-0.5 text-[0.78rem] font-semibold tabular-nums text-white/70">
        {earned.size}/{BADGES.length}
      </span>
    </button>
  );
}

/** The forest's condition: rot left by earlier choices, and how much earlier levels left undone. */
function ForestChip({ run }: { run: Run }) {
  const rot = Math.round(useBlight(run));
  const open = forestOf(run).threads.length;
  if (!rot && !open) return null;
  return (
    <div
      className="hidden items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3 py-1.5 text-[0.78rem] 2xl:flex"
      title="Rot spreads with poor choices and disasters, and stays from level to level. Good choices clear it."
    >
      <span className="h-2.5 w-2.5 rounded-full" style={{ background: rot > 40 ? C.coral : rot > 15 ? C.amber : "#7fd1a3" }} />
      <span className="tabular-nums">Rot {rot}%</span>
      {open > 0 && <span className="border-l border-white/15 pl-2 text-[#F2B84B]">{open} left undone</span>}
    </div>
  );
}

function Sheet({
  title,
  eyebrow,
  onClose,
  children,
}: {
  title: string;
  eyebrow: string;
  onClose: () => void;
  children: ReactNode;
}) {
  return (
    <div
      className="absolute inset-0 z-40 flex items-center justify-center bg-black/55 p-4 backdrop-blur-[2px] sm:p-6"
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      {/* The sheet keeps its title in view and scrolls its own contents. */}
      <div
        className={cn(panel, "animate-rise-in flex max-h-full w-full max-w-4xl flex-col p-6 sm:p-8")}
        style={{ color: C.ivory, background: "rgba(8,28,26,0.95)" }}
        role="dialog"
        aria-label={title}
      >
        <div className="flex shrink-0 items-start justify-between gap-4">
          <div>
            <Eyebrow>{eyebrow}</Eyebrow>
            <h2 className="mt-1 text-3xl leading-tight" style={serif}>
              {title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="grid h-9 w-9 place-items-center rounded-full border border-white/15 hover:bg-white/10"
            aria-label="Close"
            autoFocus
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="grove-scroll -mr-3 mt-5 min-h-0 flex-1 overflow-y-auto overscroll-contain pr-3">{children}</div>
      </div>
    </div>
  );
}

/** What a section of the top bar opens. */
export function NavPanel({
  tab,
  run,
  onClose,
  quality,
  onQuality,
  fpsText,
}: {
  tab: Tab;
  run?: Run | null;
  onClose: () => void;
  quality: "high" | "low";
  onQuality: () => void;
  fpsText: React.RefObject<HTMLSpanElement | null>;
}) {
  const inLevel = useContext(InLevelContext);
  if (tab === "story")
    return (
      <div className="absolute inset-0 z-40">
        <StorySlides onDone={onClose} doneLabel="Back to the grove" />
      </div>
    );

  if (tab === "leaderboard")
    return (
      <Sheet eyebrow="Tree of Life" title="Leaderboard" onClose={onClose}>
        <Standings limit={20} className="mx-auto max-w-2xl" />
      </Sheet>
    );

  if (tab === "characters")
    return (
      <Sheet eyebrow="Your team" title="The grove" onClose={onClose}>
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <li className="rounded-2xl border border-[#bfeec4]/30 bg-[#bfeec4]/5 p-4">
            <div className="flex items-center gap-3">
              <Portrait id="elder" size={60} />
              <div>
                <div className="text-lg" style={serif}>
                  The Elder
                </div>
                <div className="text-[0.8rem] text-[#bfeec4]">You · a small forest spirit</div>
              </div>
            </div>
            <p className="mt-3 text-[0.85rem] leading-snug text-white/75">
              The grove's new leader. You can't wake the Heartwood alone — only by helping every
              mushroom bring what it knows.
            </p>
          </li>
          {CAST.map((c) => {
            const p = PROFILES[c.id];
            const t = run?.trust[c.id] ?? 0.4;
            return (
              <li key={c.id} className="rounded-2xl border border-white/10 bg-white/5 p-4">
                <div className="flex items-center gap-3">
                  <Portrait id={c.id} size={60} mood="happy" />
                  <div className="min-w-0 flex-1">
                    <div className="text-lg" style={serif}>
                      {castRules(c.id).name}
                    </div>
                    <div className="text-[0.8rem]" style={{ color: c.look.glow }}>
                      {p.role}
                    </div>
                  </div>
                </div>
                <p className="mt-3 text-[0.85rem] leading-snug text-white/75">{p.about}</p>
                <div className="mt-2.5 flex flex-wrap gap-1.5">
                  {p.traits.map((tr) => (
                    <span
                      key={tr}
                      className="rounded-full border border-white/15 px-2.5 py-0.5 text-[0.72rem]"
                    >
                      {tr}
                    </span>
                  ))}
                </div>
                <div className="mt-3 flex items-center justify-between text-[0.75rem] text-white/60">
                  <span>Trust</span>
                  <span>{Math.round(t * 5)} / 5</span>
                </div>
                <Bar value={t} color="#7fd1a3" />
              </li>
            );
          })}
        </ul>
      </Sheet>
    );

  if (tab === "learn")
    return (
      <Sheet eyebrow="What you're practising" title="Five leadership skills" onClose={onClose}>
        <ol className="space-y-3">
          {LEVELS.map((l) => {
            const info = LEVEL_INFO[l.n];
            return (
              <li
                key={l.n}
                className="flex gap-4 rounded-2xl border border-white/10 bg-white/5 p-4"
              >
                <span
                  className="grid h-10 w-10 shrink-0 place-items-center rounded-full border text-lg"
                  style={{ borderColor: `${C.amber}88`, color: C.amber, ...serif }}
                >
                  {l.n}
                </span>
                <div>
                  <div className="text-lg leading-tight" style={serif}>
                    {l.skill}
                  </div>
                  <div className="text-[0.8rem] text-white/55">
                    Level {l.n} · {l.name} · {info.region}
                  </div>
                  <p className="mt-1.5 text-[0.9rem] text-white/85">{info.tagline}</p>
                  <p className="mt-1 text-[0.8rem] text-white/60">
                    You'll practise: {info.steps.join(" → ")}.
                  </p>
                </div>
              </li>
            );
          })}
        </ol>
      </Sheet>
    );

  if (tab === "progress") return <ProgressPage run={run} onClose={onClose} />;

  return (
    <Sheet eyebrow="Settings" title="Settings" onClose={onClose}>
      <div className="space-y-3">
        <SoundSettings />
        <div className="flex items-center justify-between rounded-xl border border-white/10 bg-white/5 px-4 py-3">
          <div>
            <div className="font-semibold">Graphics quality</div>
            <div className="text-[0.8rem] text-white/60">
              Low turns off glow effects and shadows for slower machines.{" "}
              <span ref={fpsText} className="font-mono tabular-nums" />
            </div>
          </div>
          <button
            type="button"
            onClick={onQuality}
            className="rounded-full border border-white/20 px-4 py-1.5 text-sm hover:bg-white/10"
          >
            {quality === "high" ? "High" : "Low"}
          </button>
        </div>
        {!inLevel && (
        <Link
          href="/"
          className="flex items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-4 py-3 hover:bg-white/10"
        >
          <Home className="h-4 w-4" /> Exit to home
          <span className="ml-auto text-[0.8rem] text-white/50">
            Your run is saved between levels
          </span>
        </Link>
        )}
      </div>
    </Sheet>
  );
}

const Stat = ({ k, v }: { k: string; v: string }) => (
  <div className="rounded-xl border border-white/10 bg-white/5 px-3 py-2">
    <div className="text-[0.72rem] text-white/50">{k}</div>
    <div className="font-semibold">{v}</div>
  </div>
);

/** Sound on or off, in one tap. */
export function MuteButton() {
  const { muted } = useAudioSettings();
  return (
    <button
      type="button"
      onClick={() => {
        forest().unlock();
        forest().set({ muted: !muted });
      }}
      className="grid h-9 w-9 place-items-center rounded-full border border-white/10 bg-white/5 hover:bg-white/10"
      aria-label={muted ? "Turn sound on" : "Turn sound off"}
      aria-pressed={!muted}
    >
      {muted ? (
        <VolumeX className="h-[18px] w-[18px]" />
      ) : (
        <Volume2 className="h-[18px] w-[18px]" />
      )}
    </button>
  );
}

function SoundSettings() {
  const s = useAudioSettings();
  const toggle = (label: string, help: string, on: boolean, flip: () => void) => (
    <div className="flex items-center justify-between rounded-xl border border-white/10 bg-white/5 px-4 py-3">
      <div>
        <div className="font-semibold">{label}</div>
        <div className="text-[0.8rem] text-white/60">{help}</div>
      </div>
      <button
        type="button"
        onClick={flip}
        aria-pressed={on}
        className="rounded-full border border-white/20 px-4 py-1.5 text-sm hover:bg-white/10"
      >
        {on ? "On" : "Off"}
      </button>
    </div>
  );
  return (
    <>
      {toggle("Sound", "Everything you hear in the grove.", !s.muted, () => {
        forest().unlock();
        forest().set({ muted: !s.muted });
      })}
      <label className="flex items-center justify-between gap-4 rounded-xl border border-white/10 bg-white/5 px-4 py-3">
        <span>
          <span className="block font-semibold">Music</span>
          <span className="block text-[0.8rem] text-white/60">A gentle theme for every level.</span>
        </span>
        <input
          type="range"
          min={0}
          max={1}
          step={0.05}
          value={s.music}
          onChange={(e) => forest().set({ music: Number(e.target.value) })}
          className="w-40 accent-[#F2B84B]"
          aria-label="Music volume"
        />
      </label>
      {toggle("Forest sounds", "Wind, crickets, an owl now and then.", s.ambience, () =>
        forest().set({ ambience: !s.ambience }),
      )}
      {toggle("Sound effects", "Choices, glows and the Heartwood waking.", s.effects, () =>
        forest().set({ effects: !s.effects }),
      )}
    </>
  );
}

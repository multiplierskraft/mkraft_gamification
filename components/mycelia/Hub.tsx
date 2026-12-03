import { T } from "@/engine/grove/tuning";
import {
  ArrowRight,
  Award,
  BarChart3,
  BookOpen,
  Check,
  Clock,
  Compass,
  Droplets,
  Gamepad2,
  Heart,
  Home,
  Leaf,
  Lock,
  MapPin,
  Play,
  RotateCcw,
  Search,
  Sparkles,
  Sprout,
  Sun,
  Target,
  Trophy,
  Waves,
  Zap,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";

import { checkOrgCode, knownDetails, submitDetails, type DetailsError } from "@/lib/game/details";
import { cleanName, clearPendingOrg, loadOrg, loadPlayer, orgCodeFromLink } from "@/lib/game/player";
import { cn } from "@/lib/utils";

import { cue } from "./audio";
import { CAST } from "./cast";
import { CoachSummary, ReportButton } from "./Coach";
import { BadgeHex, JournalList, Ring, bondOf } from "./Journey";
import { Celebration, finishOf } from "./Celebrate";
import { MENDS, forestOf } from "@/engine/grove/forest";
import { castRules } from "./level1";
import { C } from "./palette";
import { MushroomArt, Portrait, SpiritArt } from "./Portraits";
import { PERKS } from "./perks";
import { LEVEL_INFO, RANKS } from "./profiles";
import { BADGES, ENDINGS, KIND_LABEL, LEVELS, badgesOf, healthOf, shadowOf, type Run } from "./run";
import { ConfirmDialog, panel, serif } from "./ui";
import { HealthRing } from "./GloomWorld";
import { totalScore } from "./leaderboard";
import { Standings } from "./Standings";
import { LESSON } from "./report";

const ICONS = [Sprout, Waves, Droplets, Search, Sun];

/**
 * Choosing what to play: the five levels down the side, the one you've picked in the middle
 * with its goal, and every level as a card along the bottom. Only the next level can start.
 */
export function LevelSelect({
  run,
  note,
  onStart,
  onRestart,
  onRelaxed,
  onRename,
}: {
  run: Run;
  note?: string | null;
  onStart: () => void;
  onRestart: () => void;
  onRelaxed: (relaxed: boolean) => void;
  onRename: () => void;
}) {
  const player = loadPlayer();
  const org = loadOrg();
  const [picked, setPicked] = useState(Math.min(run.level, 5));
  const [confirmRestart, setConfirmRestart] = useState(false);
  const l = LEVELS[picked - 1];
  const info = LEVEL_INFO[picked];
  const done = run.results.find((x) => x.level === picked);
  const current = picked === run.level;
  const fresh = run.results.length === 0;
  const stateOf = (n: number) =>
    run.results.some((x) => x.level === n) ? "done" : n === run.level ? "next" : "locked";

  return (
    <div className="absolute inset-0 z-30 flex" style={{ color: C.ivory }}>
      <aside
        className="grove-scroll hidden w-72 shrink-0 flex-col overflow-y-auto border-r border-white/10 p-4 md:flex"
        style={{ background: "linear-gradient(180deg, rgba(7,25,23,0.97), rgba(7,25,23,0.92))" }}
      >
        <ol className="space-y-1.5">
          {LEVELS.map((x) => {
            const st = stateOf(x.n);
            const on = x.n === picked;
            return (
              <li key={x.n}>
                <button
                  type="button"
                  onClick={() => setPicked(x.n)}
                  className={cn(
                    "flex w-full items-center gap-3 rounded-2xl border px-3 py-3 text-left transition-colors",
                    on
                      ? "border-[#F2B84B]/80 bg-[#F2B84B]/10 shadow-[0_0_24px_rgba(242,184,75,0.15)]"
                      : "border-transparent hover:bg-white/5",
                  )}
                >
                  <span
                    className="grid h-10 w-10 shrink-0 place-items-center rounded-full border text-lg"
                    style={{
                      ...serif,
                      borderColor: on
                        ? C.amber
                        : st === "done"
                          ? "#7fd1a3"
                          : "rgba(255,255,255,0.3)",
                      color: on ? C.amber : st === "done" ? "#7fd1a3" : "rgba(255,255,255,0.6)",
                    }}
                  >
                    {st === "done" ? <Check className="h-4 w-4" /> : x.n}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span
                      className={cn("block text-[1.05rem]", st === "locked" && "text-white/60")}
                    >
                      {x.name}
                    </span>
                    <span
                      className={cn("block text-[0.8rem]", on ? "text-[#F2B84B]" : "text-white/50")}
                    >
                      {x.skill}
                    </span>
                  </span>
                  {st === "locked" && <Lock className="h-4 w-4 text-white/40" />}
                </button>
              </li>
            );
          })}
        </ol>

        <div className="mt-6 space-y-2 text-[0.8rem]">
          <div className="flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-white/5 px-3 py-2">
            <span className="min-w-0 truncate">
              <span className="text-white/55">Playing as </span>
              <span className="font-semibold">{player?.name ?? "—"}</span>
              {org && <span className="block truncate text-white/55">{org.name}</span>}
            </span>
            <button
              type="button"
              onClick={onRename}
              className="shrink-0 text-[#F2B84B] hover:underline"
            >
              Change
            </button>
          </div>
          <SideStat k="Your energy" v={`${run.energy} / 100`} />
          <SideStat k="Heartwood health" v={`${healthOf(run)} / 100`} />
          {forestOf(run).blight > 0 && <SideStat k="Rot in the forest" v={`${forestOf(run).blight}%`} />}
          {forestOf(run).gloom > 0 && <SideStat k="Gloom following you" v={`${forestOf(run).gloom}`} />}
          {forestOf(run).threads.length > 0 && (
            <div className="rounded-xl border border-[#F2B84B]/30 bg-[#F2B84B]/10 px-3 py-2">
              <div className="font-semibold text-[#F2B84B]">Left undone</div>
              <ul className="mt-1 space-y-0.5 text-white/75">
                {forestOf(run).threads.map((t) => (
                  <li key={t.id}>· {MENDS[t.id].title}</li>
                ))}
              </ul>
            </div>
          )}
          {fresh && (
            <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-3 py-2">
              <input
                type="checkbox"
                checked={run.relaxed}
                onChange={(e) => onRelaxed(e.target.checked)}
                className="h-4 w-4 accent-[#F2B84B]"
              />
              Relaxed mode: no time pressure
            </label>
          )}
        </div>

        <div className="mt-auto flex flex-col items-center gap-2 pt-6 text-center">
          <Compass className="h-9 w-9" style={{ color: C.amber }} strokeWidth={1.4} />
          <p className="text-[0.92rem] text-white/75">
            Lead with trust,
            <br />
            light the forest.
          </p>
          <div className="mt-3 flex flex-wrap justify-center gap-x-4 gap-y-1 text-[0.78rem]">
            {run.level > 1 && (
              <Link href="/sprint" className="flex items-center gap-1 text-white/60 hover:text-white">
                <Zap className="h-3.5 w-3.5" /> Spore Sprint{run.growthBonus ? "" : " (+5)"}
              </Link>
            )}
            <button
              type="button"
              onClick={() => setConfirmRestart(true)}
              className="flex items-center gap-1 text-white/60 hover:text-white"
            >
              <RotateCcw className="h-3.5 w-3.5" /> Start over
            </button>
            {confirmRestart && (
              <ConfirmDialog
                title="Start over?"
                text={`This resets the whole game on this device: your run${run.results.length ? ` and its ${run.results.length} finished level${run.results.length === 1 ? "" : "s"}` : ""}, your name and your organisation. The game starts again from the name screen, as a new player. This can't be undone.`}
                yes="Yes, start over"
                no="No, keep my run"
                onYes={() => {
                  setConfirmRestart(false);
                  onRestart();
                }}
                onNo={() => setConfirmRestart(false)}
              />
            )}
          </div>
        </div>
      </aside>

      <main className="relative flex min-w-0 flex-1 flex-col overflow-y-auto">
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              "linear-gradient(90deg, rgba(5,18,16,0.82) 0%, rgba(5,18,16,0.35) 45%, transparent 70%), linear-gradient(0deg, rgba(5,18,16,0.95) 0%, rgba(5,18,16,0.2) 32%, transparent 50%)",
          }}
        />
        <div className="relative flex flex-wrap items-start justify-between gap-6 p-6 sm:p-10">
          <div key={picked} className="animate-rise-in max-w-xl">
            <div className="text-sm font-semibold uppercase tracking-[0.3em] text-white/85">
              Level {l.n}
            </div>
            <h1 className="mt-1 text-5xl leading-none sm:text-7xl" style={serif}>
              {l.name}
            </h1>
            <p className="mt-4 text-lg leading-snug text-white/90">{info.tagline}</p>
            <div className="mt-4 flex flex-wrap gap-2 text-[0.85rem]">
              <Chip icon={<Leaf className="h-4 w-4" style={{ color: "#7fd1a3" }} />}>
                {l.skill}
              </Chip>
              <Chip icon={<Clock className="h-4 w-4" />}>~ {info.minutes}</Chip>
              <Chip icon={<MapPin className="h-4 w-4" />}>{info.region}</Chip>
            </div>
            {note && (
              <p
                className="mt-4 rounded-xl border px-3 py-2 text-[0.88rem] backdrop-blur-md"
                style={{ borderColor: `${C.amber}66`, background: `${C.amber}1f` }}
              >
                {note}
              </p>
            )}
          </div>

          <div className={cn(panel, "w-full max-w-sm p-5")}>
            <div className="flex items-center gap-2.5">
              <Target className="h-6 w-6" style={{ color: C.amber }} />
              <span className="text-xl" style={serif}>
                Your Goal
              </span>
            </div>
            <p className="mt-2 text-[0.95rem] leading-snug text-white/85">{info.goal}</p>
            <ul className="mt-3 space-y-2">
              {info.steps.map((s) => (
                <li key={s} className="flex items-center gap-3 text-[0.92rem]">
                  <span
                    className={cn(
                      "grid h-5 w-5 shrink-0 place-items-center rounded-full border",
                      done?.won
                        ? "border-[#F2B84B] bg-[#F2B84B] text-[#0B2B2B]"
                        : "border-white/40",
                    )}
                  >
                    {done?.won && <Check className="h-3 w-3" strokeWidth={3} />}
                  </span>
                  {s}
                </li>
              ))}
            </ul>
            {done && (
              <div className="mt-4 border-t border-white/10 pt-3 text-[0.82rem] text-white/70">
                <span style={{ color: done.won ? "#7fd1a3" : C.coral }}>
                  {done.won ? "Completed" : "Finished, not won"}
                </span>{" "}
                · {done.summary}
                {done.heart && (
                  <>
                    {" "}
                    · Heartwood +{done.heart.gain}
                    {done.heart.lost ? ` −${done.heart.lost}` : ""}
                  </>
                )}
                {done.badge && (
                  <span className="mt-1 flex items-center gap-1" style={{ color: C.amber }}>
                    <Award className="h-3.5 w-3.5" /> {done.badge}
                  </span>
                )}
              </div>
            )}
          </div>
        </div>

        <div className="relative flex flex-1 items-end justify-center px-6 pb-6">
          {current ? (
            <button
              type="button"
              onClick={() => {
                cue("click");
                onStart();
              }}
              autoFocus
              className="flex items-center gap-6 rounded-full px-12 py-4 text-xl text-[#0B2B2B] shadow-[0_0_40px_rgba(242,184,75,0.5)] transition-transform hover:-translate-y-0.5"
              style={{ ...serif, background: `linear-gradient(180deg, #ffd98a, ${C.amber})` }}
            >
              {fresh ? "Start Level" : `Start Level ${l.n}`} <ArrowRight className="h-6 w-6" />
            </button>
          ) : (
            <p className="rounded-full border border-white/15 bg-black/50 px-5 py-2.5 text-sm backdrop-blur-md">
              {done
                ? "You've played this one. Your next level is waiting."
                : `Opens after Level ${picked - 1}: ${LEVELS[picked - 2].name}.`}
            </p>
          )}
        </div>

        <ol className="relative flex shrink-0 gap-3 overflow-x-auto border-t border-white/10 bg-[#071a18]/85 p-4 backdrop-blur-md">
          {LEVELS.map((x) => {
            const st = stateOf(x.n);
            const on = x.n === picked;
            const [sky, light] = LEVEL_INFO[x.n].tint;
            const Icon = ICONS[x.n - 1];
            return (
              <li key={x.n} className="min-w-[10rem] flex-1">
                <button
                  type="button"
                  onClick={() => setPicked(x.n)}
                  className={cn(
                    "relative block aspect-[16/10] w-full overflow-hidden rounded-xl border-2 text-left transition-transform hover:-translate-y-0.5",
                    on ? "border-[#F2B84B]" : "border-white/10",
                  )}
                  style={{
                    background: `radial-gradient(ellipse at 50% 85%, ${light}aa 0%, ${light}22 35%, transparent 60%), linear-gradient(180deg, ${sky} 0%, #06120f 100%)`,
                  }}
                  aria-label={`Level ${x.n}: ${x.name}`}
                >
                  <Icon
                    className="absolute left-1/2 top-[38%] h-12 w-12 -translate-x-1/2 -translate-y-1/2"
                    style={{ color: light, opacity: st === "locked" ? 0.35 : 0.85 }}
                    strokeWidth={1.3}
                  />
                  <span className="absolute inset-x-0 bottom-0 flex items-center gap-2 bg-gradient-to-t from-black/80 to-transparent px-3 pb-2 pt-6 text-[0.95rem]">
                    {st === "next" ? (
                      <span
                        className="grid h-6 w-6 place-items-center rounded-full"
                        style={{ background: C.amber }}
                      >
                        <Play className="h-3 w-3 fill-[#0B2B2B] text-[#0B2B2B]" />
                      </span>
                    ) : st === "done" ? (
                      <Check className="h-4 w-4 text-[#7fd1a3]" />
                    ) : (
                      <Lock className="h-4 w-4 text-white/70" />
                    )}
                    <span className={st === "locked" ? "text-white/70" : ""}>
                      {x.n}. {x.name}
                    </span>
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
      </main>
    </div>
  );
}

const Chip = ({ icon, children }: { icon: React.ReactNode; children: React.ReactNode }) => (
  <span className="flex items-center gap-2 rounded-full border border-white/15 bg-black/40 px-3.5 py-1.5 backdrop-blur-md">
    {icon}
    {children}
  </span>
);

/**
 * Before the first run: the player's name and email (required) and organisation code (optional;
 * fixed when they came with an invite link). Players and organisations are shared by every game,
 * so details given in another game are filled in.
 */
export function NameStep({ onDone }: { onDone: () => void }) {
  const [name, setName] = useState(() => loadPlayer()?.name ?? "");
  const [email, setEmail] = useState(() => loadPlayer()?.email ?? "");
  // A code from a join link is fixed: the player joins that organisation and can't change it
  // here. Otherwise the organisation they already joined, which they can change.
  const [linkCode] = useState(() => orgCodeFromLink()?.toUpperCase() ?? null);
  const [org, setOrg] = useState(() => linkCode ?? loadOrg()?.code ?? "");
  const [error, setError] = useState<DetailsError | null>(null);
  const [checking, setChecking] = useState(false);
  // The link's organisation, once checked: its name to show, or "bad" (then the field opens up).
  const [linkOrg, setLinkOrg] = useState<{ code: string; name: string } | "bad" | null>(null);
  useEffect(() => {
    let live = true;
    // Details given in another game (or on another visit) fill the form.
    void knownDetails().then((d) => {
      if (!live) return;
      setName((v) => v || d.name);
      setEmail((v) => v || d.email);
      if (!linkCode) setOrg((v) => v || d.org);
    });
    if (linkCode)
      void checkOrgCode(linkCode).then((found) => {
        if (!live) return;
        if (found === "unknown") {
          setLinkOrg("bad");
          setOrg("");
          setError({ field: "org", text: "Your invite link's code isn't valid. Type the code from your facilitator." });
        } else if (found !== "offline") setLinkOrg(found);
      });
    return () => {
      live = false;
    };
  }, [linkCode]);
  const locked = !!linkCode && linkOrg !== "bad";
  const ok = cleanName(name).length > 0 && email.trim().length > 0 && !checking;
  const submit = async () => {
    if (!ok) return;
    setError(null);
    setChecking(true);
    const bad = await submitDetails({ name, email, org });
    setChecking(false);
    if (bad) return setError(bad);
    clearPendingOrg();
    cue("click");
    onDone();
  };
  const field =
    "w-full rounded-xl border border-white/15 bg-black/30 px-4 py-3 text-lg outline-none focus:border-[#F2B84B]";
  const bad = (f: DetailsError["field"]) => error?.field === f;
  return (
    <div
      className="absolute inset-0 z-30 grid place-items-center overflow-y-auto p-4"
      style={{ color: C.ivory, background: "rgba(5,18,16,0.82)" }}
      role="dialog"
      aria-label="Your details"
    >
      <form
        className={cn(panel, "w-full max-w-md p-6")}
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <div className="text-[0.8rem] font-semibold uppercase tracking-[0.25em] text-[#F2B84B]">
          Before you begin
        </div>
        <h1 className="mt-2 text-3xl leading-tight" style={serif}>
          Tell the grove who you are
        </h1>
        <p className="mt-2 text-[0.92rem] leading-snug text-white/75">
          Your name goes on the leaderboard and your report. Your facilitator uses your email to
          find your results.
        </p>
        <label className="mt-4 block text-[0.85rem] text-white/75" htmlFor="det-name">
          Your name
        </label>
        <input
          id="det-name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          autoFocus
          required
          maxLength={24}
          placeholder="Your name"
          autoComplete="name"
          aria-invalid={bad("name")}
          className={cn(field, "mt-1.5", bad("name") && "border-[#F4A497]")}
        />
        <label className="mt-4 block text-[0.85rem] text-white/75" htmlFor="det-email">
          Email
        </label>
        <input
          id="det-email"
          type="email"
          value={email}
          onChange={(e) => {
            setEmail(e.target.value);
            if (bad("email")) setError(null);
          }}
          required
          maxLength={254}
          placeholder="name@company.com"
          autoComplete="email"
          aria-invalid={bad("email")}
          className={cn(field, "mt-1.5", bad("email") && "border-[#F4A497]")}
        />
        <label className="mt-4 block text-[0.85rem] text-white/75" htmlFor="org-code">
          Organisation code {!locked && <span className="text-white/45">(optional)</span>}
        </label>
        <input
          id="org-code"
          value={org}
          readOnly={locked}
          aria-readonly={locked}
          title={locked ? "Set by your invite link" : undefined}
          onChange={(e) => {
            if (locked) return;
            setOrg(e.target.value.toUpperCase());
            if (bad("org")) setError(null);
          }}
          maxLength={24}
          placeholder="e.g. ACME-24"
          autoComplete="off"
          spellCheck={false}
          aria-invalid={bad("org")}
          aria-describedby="org-help"
          className={cn(
            field,
            "mt-1.5 font-mono tracking-wider",
            locked && "cursor-not-allowed border-[#7fd1a3]/40 bg-[#7fd1a3]/10 text-white/80 focus:border-[#7fd1a3]/40",
            bad("org") && "border-[#F4A497]",
          )}
        />
        <p id="org-help" className={cn("mt-1.5 text-[0.8rem]", locked ? "text-[#bfeec4]" : "text-white/50")}>
          {locked
            ? `From your invite link${linkOrg ? `: you're joining ${linkOrg.name}.` : "."}`
            : "From your facilitator or invite link. Leave it blank if you don't have one."}
        </p>
        {error && (
          <p role="alert" className="mt-3 text-[0.88rem] text-[#F4A497]">
            {error.text}
          </p>
        )}
        <button
          type="submit"
          disabled={!ok}
          className="mt-4 flex w-full items-center justify-center gap-2 rounded-full py-3 text-lg text-[#0B2B2B] transition-opacity disabled:opacity-40"
          style={{ ...serif, background: `linear-gradient(180deg, #ffd98a, ${C.amber})` }}
        >
          {checking ? "Checking…" : "Continue"} <ArrowRight className="h-5 w-5" />
        </button>
      </form>
    </div>
  );
}

const SideStat = ({ k, v }: { k: string; v: string }) => (
  <div className="flex items-center justify-between rounded-xl border border-white/10 bg-white/5 px-3 py-2">
    <span className="text-white/55">{k}</span>
    <span className="font-semibold">{v}</span>
  </div>
);

/** Each ending's subtitle and the Elder's last word. */
const ENDING_WORDS: Record<string, { sub: string; quote: string }> = {
  bloom: {
    sub: "You brought the forest back to balance.",
    quote:
      "The forest is not perfect, but it is alive, connected, and growing — because of all of us.",
  },
  flicker: {
    sub: "The Heartwood lives, but it's still pale.",
    quote: "We made it. Next time, I want us to make it without wearing everyone out.",
  },
  dark: {
    sub: "The Gloom took more than the grove could give.",
    quote: "We'll try again. This time I'll listen sooner, and to everyone.",
  },
};

/**
 * After Level 5: the ending, your team and how they feel about you, the five skills, the
 * Grove Score, your leadership style and your badges.
 */
export function FinalScreen({ run, onReplay }: { run: Run; onReplay: () => void }) {
  const key = run.ending ?? "dark";
  const ending = ENDINGS[key];
  const words = ENDING_WORDS[key];
  const health = healthOf(run);
  const score = totalScore(run);
  const shadow = shadowOf(run);
  const player = loadPlayer();
  const total = Math.max(1, shadow.command + shadow.avoid + shadow.collaborate);
  const earned = badgesOf(run);
  const won = run.results.filter((r) => r.won).length;
  const trusted = Object.values(run.trust).filter((t) => t >= T.trustedAt).length;
  const avgTrust = Object.values(run.trust).reduce((a, b) => a + b, 0) / 5;
  const finish = finishOf(won, health, run.ending === "bloom");
  const story = journeyLines(run);
  const left = forestOf(run).threads;
  return (
    <div
      className="absolute inset-0 z-30 overflow-y-auto"
      style={{
        color: C.ivory,
        background:
          "linear-gradient(90deg, rgba(5,18,16,0.88) 0%, rgba(5,18,16,0.5) 45%, rgba(5,18,16,0.75) 100%), linear-gradient(0deg, rgba(5,18,16,0.95) 0%, transparent 50%)",
      }}
      role="dialog"
      aria-label="Your ending"
    >
      <div className="mx-auto grid max-w-7xl gap-5 px-5 py-6 sm:px-8 lg:grid-cols-[1fr_22rem]">
        <div className="min-w-0">
          <Celebration finish={finish} />
          <div className="flex flex-wrap items-center gap-2 text-[0.95rem]" style={{ color: C.amber }}>
            <Sparkles className="h-5 w-5" /> Journey Complete
            {finish && (
              <span
                className="rounded-full px-3 py-0.5 text-[0.78rem] font-semibold uppercase tracking-wide text-[#0B2B2B]"
                style={{ background: finish === "perfect" ? "linear-gradient(90deg,#ffd98a,#F2B84B,#7fd1a3)" : C.amber }}
              >
                {finish === "perfect" ? "A perfect journey" : "A strong journey"}
              </span>
            )}
          </div>
          <h1
            className={cn("mt-1 text-5xl leading-none sm:text-6xl", finish && "bg-clip-text text-transparent")}
            style={{
              ...serif,
              ...(finish
                ? { backgroundImage: "linear-gradient(90deg, #fff3c9, #F2B84B 45%, #7fd1a3)", filter: "drop-shadow(0 0 18px rgba(242,184,75,0.45))" }
                : {}),
            }}
          >
            {ending.title}
          </h1>
          <p className="mt-2 text-2xl" style={{ ...serif, color: C.amber }}>
            {words.sub}
          </p>
          <p className="mt-3 max-w-xl text-[1rem] leading-relaxed text-white/85">{ending.line}</p>

          <div className="mt-5 grid max-w-xl grid-cols-2 gap-3">
            <div className={cn(panel, "flex items-center gap-3 p-4")}>
              <HealthRing value={health} size={56} />
              <div>
                <div className="text-[0.75rem] uppercase tracking-wide text-white/55">
                  Heartwood health
                </div>
                <div className="text-3xl tabular-nums" style={serif}>
                  {health}
                  <span className="text-base text-white/55"> / 100</span>
                </div>
                <div className="text-[0.72rem] text-white/50">Your main score</div>
              </div>
            </div>
            <div className={cn(panel, "p-4")}>
              <div className="text-[0.75rem] uppercase tracking-wide text-white/55">
                Total points
              </div>
              <div className="text-3xl tabular-nums" style={serif}>
                {score}
              </div>
              <div className="text-[0.72rem] text-white/50">
                Every point earned across the five levels
              </div>
            </div>
          </div>
          <section
            className="mt-5 max-w-xl rounded-2xl border px-4 py-3.5 backdrop-blur-md"
            style={{ borderColor: `${C.amber}55`, background: "rgba(10,32,29,0.82)" }}
          >
            <h2 className="text-lg" style={{ ...serif, color: C.amber }}>
              How your journey reached the Heartwood
            </h2>
            <ol className="mt-2 space-y-1.5">
              {story.map((x) => (
                <li key={x.n} className="flex gap-2.5 text-[0.88rem] leading-snug">
                  <span
                    className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full text-[0.7rem] font-bold text-[#0B2B2B]"
                    style={{ background: x.good ? "#7fd1a3" : "rgba(255,255,255,0.35)" }}
                  >
                    {x.n}
                  </span>
                  <span className={x.good ? "text-white/90" : "text-white/60"}>{x.text}</span>
                </li>
              ))}
            </ol>
            {left.length > 0 && (
              <p className="mt-2 text-[0.8rem] text-white/55">
                Left unfinished: {left.map((t) => MENDS[t.id].title).join("; ")}.
              </p>
            )}
          </section>
          <ReportButton run={run} name={player?.name ?? "Player"} />

          <div
            className="mt-5 flex max-w-xl items-center gap-4 rounded-2xl border border-white/15 px-4 py-3 backdrop-blur-md"
            style={{ background: "rgba(10,32,29,0.82)" }}
          >
            <Portrait id="elder" size={60} />
            <p className="text-[1rem] leading-snug text-white/90">
              “{words.quote}”
              <span className="mt-0.5 block text-[0.85rem] text-white/55">— The Elder</span>
            </p>
          </div>

          <CoachSummary run={run} />

          <ul className="mt-6 grid grid-cols-3 gap-2 sm:grid-cols-6">
            {CAST.map((c) => {
              const t = run.trust[c.id];
              return (
                <li key={c.id} className="flex flex-col items-center text-center">
                  <MushroomArt
                    id={c.id}
                    className="h-24 w-24"
                    mood={t >= 0.55 ? "happy" : t >= 0.35 ? "calm" : "sad"}
                    lit={0.35 + t * 0.65}
                  />
                  <span className="font-semibold">{castRules(c.id).name}</span>
                  <span className="text-[0.78rem]" style={{ color: c.look.glow }}>
                    {bondOf(t)}
                  </span>
                  <Hearts n={Math.round(t * 4)} color={c.look.glow} />
                </li>
              );
            })}
            <li className="flex flex-col items-center text-center">
              <SpiritArt className="h-24 w-24" mood="happy" />
              <span className="font-semibold">The Elder</span>
              <span className="text-[0.78rem] text-[#bfeec4]">{RANKS[won]}</span>
              <Hearts n={Math.round(avgTrust * 4)} color="#7fd1a3" />
            </li>
          </ul>

          <JournalList run={run} className="mt-6" />

          <section className={cn(panel, "mt-6 p-5")}>
            <h2 className="flex items-center gap-2 text-xl" style={serif}>
              <Sun className="h-5 w-5" style={{ color: C.amber }} /> What You Learned
            </h2>
            <p className="mt-1 text-[0.85rem] text-white/65">
              Five places, five leadership skills. What you did in each, and the lesson to take with
              you.
            </p>
            <ul className="mt-3 grid gap-2 sm:grid-cols-2 xl:grid-cols-5">
              {LEVELS.map((l) => {
                const r = run.results.find((x) => x.level === l.n);
                const skill = r && Object.values(r.skills)[0];
                const [sky, light] = LEVEL_INFO[l.n].tint;
                return (
                  <li
                    key={l.n}
                    className="flex flex-col rounded-xl border p-3"
                    style={{
                      borderColor: `${light}55`,
                      background: `linear-gradient(160deg, ${sky}cc, rgba(6,18,15,0.9))`,
                    }}
                  >
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="font-semibold leading-tight">{l.skill}</span>
                      {skill !== undefined && (
                        <span className="text-[0.8rem] tabular-nums" style={{ color: light }}>
                          {skill}
                        </span>
                      )}
                    </div>
                    <div className="text-[0.75rem]" style={{ color: light }}>
                      {l.name}
                    </div>
                    {r && (
                      <p className="mt-2 text-[0.8rem] leading-snug text-white/85">{r.summary}.</p>
                    )}
                    <p className="mt-2 text-[0.8rem] leading-snug text-white/65">{LESSON[l.n]}</p>
                    {r?.heart && (
                      <div className="mt-auto pt-2 text-[0.72rem] text-white/55">
                        Heartwood +{r.heart.gain}
                        {r.heart.lost ? ` · −${r.heart.lost} to the Gloom` : ""}
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>
        </div>

        <aside className="space-y-4">
          <section className={cn(panel, "p-5")}>
            <h2 className="flex items-center gap-2 text-xl" style={serif}>
              <Trophy className="h-5 w-5" style={{ color: C.amber }} /> Leaderboard
            </h2>
            <Standings className="mt-1" />
          </section>
          <section className={cn(panel, "p-5")}>
            <h2 className="flex items-center gap-2 text-xl" style={serif}>
              <Sprout className="h-5 w-5" style={{ color: "#7cc46a" }} /> Heartwood Health
            </h2>
            <div className="mt-3 flex items-center gap-4">
              <HealthRing value={health} size={88} />
              <div>
                <div className="text-4xl tabular-nums" style={serif}>
                  {health}
                  <span className="text-xl text-white/55"> / 100</span>
                </div>
                <p className="text-[0.8rem] leading-snug text-white/65">
                  Your score. It started grey at 20. Blooms at 80, recovers at 50.
                </p>
              </div>
            </div>
            <ul className="mt-3 space-y-1 text-[0.78rem]">
              {run.results.map((r) => (
                <li
                  key={r.level}
                  className="flex justify-between gap-2 rounded-lg bg-black/25 px-2.5 py-1"
                >
                  <span className="text-white/70">{LEVELS[r.level - 1].name}</span>
                  <span className="tabular-nums">
                    <span style={{ color: "#7fd1a3" }}>+{r.heart?.gain ?? 0}</span>
                    {r.heart?.lost ? (
                      <span style={{ color: C.coral }}> −{r.heart.lost}</span>
                    ) : null}
                  </span>
                </li>
              ))}
            </ul>
          </section>

          <section className={cn(panel, "p-5")}>
            <h2 className="flex items-center gap-2 text-xl" style={serif}>
              <BarChart3 className="h-5 w-5" style={{ color: C.amber }} /> Progress Summary
            </h2>
            <ul className="mt-2 divide-y divide-white/10 text-[0.9rem]">
              <Row
                icon={<Trophy className="h-4 w-4 text-[#F2B84B]" />}
                k="Levels won"
                v={`${won} / 5`}
              />
              <Row
                icon={<Heart className="h-4 w-4 fill-[#E86A5A] text-[#E86A5A]" />}
                k="Mushrooms who trust you"
                v={`${trusted} / 5`}
              />
              <Row
                icon={<BookOpen className="h-4 w-4 text-[#F2B84B]" />}
                k="Clues collected"
                v={`${run.clues.length} / 5`}
              />
              <Row
                icon={<Gamepad2 className="h-4 w-4 text-[#8A6BBE]" />}
                k="Spore Sprint bonus"
                v={run.growthBonus ? `+${run.growthBonus}` : "—"}
              />
              <Row
                icon={<Zap className="h-4 w-4 text-[#7fd1a3]" />}
                k="Energy left"
                v={`${run.energy} / 100`}
              />
              <Row
                icon={<Compass className="h-4 w-4 text-[#8fd8ff]" />}
                k="Hidden finds"
                v={`${run.perks?.length ?? 0} / ${PERKS.length}`}
              />
            </ul>
            <div className="mt-3 text-[0.82rem] text-white/70">How you led</div>
            <div className="mt-1.5 flex h-2.5 overflow-hidden rounded-full">
              <span
                style={{ width: `${(shadow.collaborate / total) * 100}%`, background: "#7fd1a3" }}
              />
              <span style={{ width: `${(shadow.command / total) * 100}%`, background: C.amber }} />
              <span style={{ width: `${(shadow.avoid / total) * 100}%`, background: C.coral }} />
            </div>
            <div className="mt-1.5 flex flex-wrap gap-x-3 text-[0.75rem]">
              <span style={{ color: "#7fd1a3" }}>
                Collaborate {Math.round((shadow.collaborate / total) * 100)}%
              </span>
              <span style={{ color: C.amber }}>
                Command {Math.round((shadow.command / total) * 100)}%
              </span>
              <span style={{ color: C.coral }}>
                Avoid {Math.round((shadow.avoid / total) * 100)}%
              </span>
            </div>
          </section>

          <section className={cn(panel, "p-5")}>
            <h2 className="flex items-center justify-between text-xl" style={serif}>
              <span className="flex items-center gap-2">
                <Award className="h-5 w-5" style={{ color: C.amber }} /> Badges Earned
              </span>
              <span className="text-base tabular-nums text-white/70">{earned.length} / 5</span>
            </h2>
            <ul className="mt-3 grid grid-cols-3 gap-2">
              {BADGES.map((b) => (
                <li key={b.id} title={b.how} className="flex flex-col items-center text-center">
                  <BadgeHex id={b.id} earned={earned.includes(b.id)} size={60} />
                  <span className="mt-1 text-[0.72rem] leading-tight text-white/75">{b.id}</span>
                </li>
              ))}
            </ul>
          </section>
        </aside>

        <div className="flex flex-wrap items-center justify-center gap-3 pb-4 lg:col-span-2">
          <button
            type="button"
            onClick={onReplay}
            className="flex items-center gap-3 rounded-full px-10 py-3.5 text-lg text-[#0B2B2B] shadow-[0_0_30px_rgba(242,184,75,0.45)] transition-transform hover:-translate-y-0.5"
            style={{ ...serif, background: `linear-gradient(180deg, #ffd98a, ${C.amber})` }}
          >
            <Play className="h-5 w-5 fill-current" /> Play Again
          </button>
          <Link
            href="/"
            className="flex items-center gap-2 rounded-full border border-white/25 bg-black/40 px-7 py-3.5 backdrop-blur-md hover:bg-white/10"
          >
            <Home className="h-4 w-4" /> Back to home
          </Link>
        </div>
      </div>
    </div>
  );
}

/**
 * The run as one story, level by level: what each did for the Heartwood, ending with whether the
 * water reached it and whether the quietest voice was heard.
 */
function journeyLines(run: Run): { n: number; text: string; good: boolean }[] {
  const r = (n: number) => run.results.find((x) => x.level === n);
  const heard = run.clues.length;
  const out: { n: number; text: string; good: boolean }[] = [];
  if (r(1))
    out.push({
      n: 1,
      good: heard >= 4,
      text: `${heard} of 5 voices were heard in the council${run.clues.includes("morel") ? ", Morel's among them" : ""}. What they shared became your clues.`,
    });
  if (r(2))
    out.push({
      n: 2,
      good: run.shortcut,
      text: run.shortcut
        ? "The warning reached the Heartwood word for word, and opened a shortcut root."
        : "The warning reached the Heartwood changed, so the roots kept guessing.",
    });
  if (r(3))
    out.push({
      n: 3,
      good: run.accord === "full",
      text:
        run.accord === "full"
          ? "Chanterelle and Bracket agreed to reopen the north spring and share the pool."
          : "The two banks never truly agreed, and the knot stayed tied.",
    });
  if (r(4))
    out.push({
      n: 4,
      good: run.causeFound,
      text: run.causeFound
        ? "You proved the blocked north spring was the cause of the rot."
        : "The true cause of the rot stayed hidden.",
    });
  const f = r(5)?.carry.finale;
  if (r(5)) {
    const water = f?.water;
    const quiet = f?.quiet;
    out.push({
      n: 5,
      good: water === "good" && quiet === "good",
      text: `${
        water === "good"
          ? "Water reached the Heartwood, running clear through the north spring."
          : water === "ok"
            ? "Some water reached the Heartwood, but not all it needed."
            : "The water never reached the Heartwood."
      } ${
        quiet === "good"
          ? "And the quietest voice was finally heard: Morel saw what everyone missed, and lit the way."
          : "But Morel, the quietest voice, was never really heard."
      }`,
    });
  }
  return out;
}

const Row = ({ icon, k, v }: { icon: React.ReactNode; k: string; v: string }) => (
  <li className="flex items-center gap-3 py-2">
    {icon}
    <span className="flex-1">{k}</span>
    <span className="font-semibold tabular-nums">{v}</span>
  </li>
);

function Hearts({ n, color }: { n: number; color: string }) {
  return (
    <span className="mt-1 flex gap-0.5" aria-label={`${n} of 4 hearts`}>
      {[0, 1, 2, 3].map((i) => (
        <Heart
          key={i}
          className="h-3.5 w-3.5"
          style={{ color, fill: i < n ? color : "transparent", opacity: i < n ? 1 : 0.4 }}
        />
      ))}
    </span>
  );
}

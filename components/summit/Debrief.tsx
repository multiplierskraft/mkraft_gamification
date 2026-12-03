import { useEffect, useState } from "react";
import { metricIcon } from "@/components/summit/icons";
import { ArrowDown, ArrowRight, Award, Download, Home, RotateCcw, UserRound } from "lucide-react";

import {
  coachDebrief,
  consequenceChains,
  expeditionHealth,
  fmtClock,
  fmtDuration,
  keyMoments,
  recognitions,
} from "@/engine/summit/engine";
import {
  changesSincePrevious,
  loadProfile,
  profileRunOf,
  type LevelChange,
} from "@/components/summit/profile";
import type { GameState } from "@/engine/summit/types";
import { CAPABILITIES } from "@/engine/summit/world";
import { loadPlayer } from "@/lib/game/player";
import { cn } from "@/lib/utils";

import { DeltaChips, HudButton, METRIC_KEYS, Ornament, Portrait, useWorld } from "./meta";
import { BaselineCompare } from "./Baseline";
import { CrewFeedback } from "./Crew";
import { JourneyMatrix } from "./Skills";
import { WorldScene } from "./WorldScene";
import { FingerprintBars } from "./Panels";
import { MedallionShowcase } from "./Medallions";
import { evaluateMedallions } from "@/engine/summit/medallions";

export function Debrief({
  s,
  onReplay,
  onHome,
  onProfile,
}: {
  s: GameState;
  onReplay: () => void;
  onHome: () => void;
  onProfile: () => void;
}) {
  const moments = keyMoments(s);
  const chains = consequenceChains(s);
  const recs = recognitions(s);
  const coach = coachDebrief(s);
  const health = expeditionHealth(s);
  const world = useWorld();
  const [tab, setTab] = useState<"story" | "growth" | "journal">("story");
  const copy = world.outcomes[s.outcome ?? "retreat"];
  const verdict = {
    ...copy,
    tone:
      s.outcome === "summit" ? "text-gold" : s.outcome === "partial" ? "text-ivory" : "text-fall",
  };
  const shown = world.formatProgress(s.altitude);

  return (
    <div className="relative min-h-screen bg-background">
      <div className="relative h-[46vh] min-h-[320px] overflow-hidden">
        <WorldScene
          level={s.camp}
          progress={s.outcome === "partial" ? 0.5 : 0}
          pressure={s.outcome === "retreat" ? 0.8 : 0.2}
          cinematic
          showLabels={false}
          className="absolute inset-0 h-full w-full"
        />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-background via-background/40 to-transparent" />
        <div className="absolute inset-x-0 bottom-6 mx-auto max-w-6xl px-6">
          <div className="hud-label text-[0.82rem] text-gold-soft">
            {world.kind} debrief · {world.title}
          </div>
          <h1 className={cn("mt-1 font-display text-5xl sm:text-6xl", verdict.tone)}>
            {verdict.title}
          </h1>
          <p className="mt-1 max-w-2xl font-display text-xl text-ivory/75">{verdict.line}</p>
          <div className="mt-3 flex flex-wrap gap-4 font-mono text-[0.78rem] uppercase tracking-wide text-muted-foreground">
            <span>
              {world.progressName} {shown.value} {shown.unit}
            </span>
            <span>Mission health {health}</span>
            <span>
              {s.log.filter((l) => l.kind === "decision" || l.kind === "crisis").length} decisions
            </span>
            <span>{s.evidence.length} observations</span>
            <span>{fmtDuration(s.activeMs)} in mission</span>
          </div>
        </div>
      </div>

      <div className="mx-auto max-w-6xl px-6 pb-16 pt-4">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-gold/40 bg-gold/5 px-4 py-3">
          <div className="text-[0.92rem] text-ivory/85">
            <span className="font-semibold text-ivory">Your report is ready.</span> Keep it, or share it
            with your facilitator or manager.
          </div>
          <ReportDownload s={s} />
        </div>
        <ProfileNote s={s} onOpen={onProfile} />
        <div
          className="mb-6 flex flex-wrap items-center gap-2"
          role="tablist"
          aria-label="Debrief sections"
        >
          {(
            [
              ["story", "The story"],
              ["growth", "Your growth"],
              ["journal", "Your journal"],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              role="tab"
              aria-selected={tab === id}
              onClick={() => setTab(id)}
              className={cn(
                "rounded-full border px-5 py-2 text-sm transition-colors",
                tab === id
                  ? "border-gold bg-gold/15 text-gold"
                  : "border-white/10 text-muted-foreground hover:text-ivory",
              )}
            >
              {label}
            </button>
          ))}
          <span className="ml-auto text-[0.84rem] text-muted-foreground">
            Guidance used: {s.hintsUsed ?? 0} hint{(s.hintsUsed ?? 0) === 1 ? "" : "s"}
          </span>
        </div>

        {tab === "story" && (
          <div className="grid gap-6 lg:grid-cols-2">
            <div className="space-y-6">
              <section className="hud-panel rounded-2xl p-5">
                <Ornament>World outcome</Ornament>
                <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
                  {METRIC_KEYS.map((k) => {
                    const d = s.metrics[k] - world.startMetrics[k];
                    const ui = world.metrics[k];
                    const Icon = metricIcon(ui.icon);
                    return (
                      <div key={k} className="rounded-lg border border-white/10 bg-black/20 p-3">
                        <div className="flex items-center gap-1.5 text-[0.78rem] text-muted-foreground">
                          <Icon className="h-3.5 w-3.5" style={{ color: ui.color }} /> {ui.label}
                        </div>
                        <div className="mt-1 flex items-baseline gap-2">
                          <span className="hud-num text-2xl text-ivory">{s.metrics[k]}</span>
                          <span
                            className={cn("hud-num text-xs", d >= 0 ? "text-rise" : "text-fall")}
                          >
                            {d >= 0 ? "+" : ""}
                            {d}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
                <div className="mt-4 grid grid-cols-5 gap-2">
                  {world.characters.map(({ id, name }) => (
                    <div key={id} className="flex flex-col items-center text-center">
                      <Portrait id={id} size={44} ring={s.chars[id].relationship} />
                      <span className="mt-1 text-[0.84rem] text-ivory">{name}</span>
                      <span className="font-mono text-[0.7rem] uppercase text-muted-foreground">
                        {s.chars[id].mood}
                      </span>
                    </div>
                  ))}
                </div>
              </section>

              {/* Decision replay */}
              <section className="hud-panel rounded-2xl p-5">
                <Ornament>Decision replay · moments that mattered</Ornament>
                <ol className="mt-4 space-y-3">
                  {moments.map((m, i) => (
                    <li key={m.id} className="flex gap-3">
                      <span className="hud-medallion grid h-8 w-8 shrink-0 place-items-center font-mono text-xs text-gold">
                        {i + 1}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="font-mono text-[0.7rem] uppercase tracking-wide text-muted-foreground">
                          Day {m.chapter + 1} · {fmtClock(m.clock)} · {m.kind}
                        </div>
                        <div className="text-sm text-ivory">{m.title}</div>
                        <p className="text-[0.84rem] leading-snug text-muted-foreground">
                          {m.detail}
                        </p>
                        <div className="mt-1">
                          <DeltaChips effects={m.effects} size="xs" />
                        </div>
                      </div>
                    </li>
                  ))}
                </ol>
              </section>

              {/* Consequence chains */}
              <section className="hud-panel rounded-2xl p-5">
                <Ornament>Consequence chains</Ornament>
                {chains.length === 0 ? (
                  <p className="mt-3 text-sm text-muted-foreground">
                    No delayed consequences landed. Your choices didn't come back to bite — or you
                    never took one that would.
                  </p>
                ) : (
                  <div className="mt-4 grid gap-3 sm:grid-cols-2">
                    {chains.map((c, i) => (
                      <div
                        key={i}
                        className={cn(
                          "rounded-lg border p-3",
                          c.tone === "bad"
                            ? "border-fall/30 bg-fall/5"
                            : c.tone === "warn"
                              ? "border-amber-300/30 bg-amber-300/5"
                              : "border-rise/30 bg-rise/5",
                        )}
                      >
                        <div className="text-[0.84rem] text-muted-foreground">Decision</div>
                        <div className="text-sm text-ivory">{c.cause}</div>
                        <ArrowDown className="my-1 h-3.5 w-3.5 text-muted-foreground" />
                        <div className="text-[0.84rem] text-muted-foreground">Later</div>
                        <div
                          className={cn(
                            "text-sm",
                            c.tone === "bad"
                              ? "text-fall"
                              : c.tone === "warn"
                                ? "text-amber-300"
                                : "text-rise",
                          )}
                        >
                          {c.effect}
                        </div>
                        <p className="mt-1 text-[0.8rem] text-muted-foreground">{c.detail}</p>
                        <div className="mt-1">
                          <DeltaChips effects={c.effects} size="xs" />
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>
          </div>
        )}

        {tab === "growth" && (
          <div className="grid gap-6 lg:grid-cols-2">
            <div className="space-y-6">
              <section className="hud-panel rounded-2xl border-gold/40 p-5">
                <Ornament>Your leadership journey</Ornament>
                <div className="mt-4">
                  <JourneyMatrix s={s} />
                </div>
              </section>
              <section className="hud-panel rounded-2xl border-gold/30 p-5">
                <Ornament>Learning coach</Ornament>
                <div className="mt-3 space-y-2.5">
                  {coach.lines.map((l, i) => (
                    <p key={i} className="text-[0.85rem] leading-relaxed text-ivory/85">
                      {l}
                    </p>
                  ))}
                </div>
                <div className="mt-4 flex items-start gap-2 rounded-lg border border-gold/40 bg-gold/5 p-3 text-[0.82rem] text-gold-soft">
                  <ArrowRight className="mt-0.5 h-4 w-4 shrink-0" /> {coach.practice}
                </div>
              </section>
            </div>
            <div className="space-y-6">
              <section className="hud-panel rounded-2xl p-5">
                <Ornament>{s.baseline ? "You said · you showed" : "Where you are now"}</Ornament>
                <div className="mt-3">
                  <BaselineCompare s={s} />
                </div>
              </section>
              {s.crew && (
                <section className="hud-panel rounded-2xl p-5">
                  <Ornament>What your crew said</Ornament>
                  <CrewFeedback s={s} />
                </section>
              )}
              <section className="hud-panel rounded-2xl p-5">
                <Ornament>Leadership fingerprint</Ornament>
                <p className="mt-2 text-[0.82rem] text-muted-foreground">
                  Each line is backed by the behaviour shown — never by a single answer.
                </p>
                <div className="mt-4">
                  <FingerprintBars s={s} />
                </div>
              </section>
              <section className="hud-panel rounded-2xl p-5">
                <Ornament>Recognition earned</Ornament>
                {recs.length === 0 ? (
                  <p className="mt-3 text-sm text-muted-foreground">
                    No recognitions this climb. They're earned by consistent patterns, not single
                    moves.
                  </p>
                ) : (
                  <div className="mt-3 space-y-2">
                    {recs.map((r) => (
                      <div
                        key={r.id}
                        className="flex items-start gap-3 rounded-lg border border-gold/25 bg-gold/5 p-3"
                      >
                        <span className="hud-medallion grid h-9 w-9 shrink-0 place-items-center text-gold">
                          <Award className="h-4 w-4" />
                        </span>
                        <div>
                          <div className="font-display text-lg leading-tight text-ivory">
                            {r.title}
                          </div>
                          <p className="text-[0.84rem] text-muted-foreground">{r.detail}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>
              <section className="hud-panel rounded-2xl p-5">
                <Ornament>HUD Medallions</Ornament>
                <p className="mt-2 text-[0.82rem] text-muted-foreground">
                  Cosmetic crests unlocked during this mission stay available on your HUD across
                  runs.
                </p>
                <div className="mt-3">
                  <MedallionShowcase
                    unlockedIds={Array.from(
                      new Set([...(s.medallions ?? []), ...evaluateMedallions(s)]),
                    )}
                    equippedId={s.equippedMedallion}
                  />
                </div>
              </section>
            </div>
          </div>
        )}

        {tab === "journal" && (
          <div className="grid gap-6 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
            <JournalReview s={s} />
            <div className="space-y-6">
              <section className="hud-panel rounded-2xl p-5">
                <Ornament>Take it back to work</Ornament>
                <ul className="mt-3 space-y-2">
                  {world.transfer.map((q) => (
                    <li key={q} className="flex gap-2 text-[0.84rem] leading-snug text-ivory/85">
                      <span className="text-gold">◇</span>
                      {q}
                    </li>
                  ))}
                </ul>
              </section>
            </div>
          </div>
        )}

        <div className="mt-8 space-y-2">
          <div className="flex flex-wrap gap-3">
            <ReportDownload s={s} />
            <HudButton
              onClick={onReplay}
              className="flex items-center gap-2 rounded-full border border-gold bg-gold/90 px-6 py-3 text-background hover:bg-gold"
            >
              <RotateCcw className="h-4 w-4" />
              <span className="hud-label text-sm font-semibold">Play again</span>
            </HudButton>
            <HudButton
              onClick={onHome}
              className="hud-panel flex items-center gap-2 rounded-full px-5 py-3 text-ivory/80 hover:text-ivory"
            >
              <Home className="h-4 w-4" />
              <span className="hud-label text-xs">Mission library</span>
            </HudButton>
          </div>
          <p className="text-[0.78rem] text-muted-foreground">
            Different starting conditions and events next time — the same behaviours will still show
            up.
          </p>
        </div>
      </div>
    </div>
  );
}

function JournalReview({ s }: { s: GameState }) {
  const world = useWorld();
  const entries = (s.journal ?? []).filter((j) => !j.skipped);
  return (
    <section className="hud-panel rounded-2xl p-5">
      <Ornament>Your leadership journal</Ornament>
      {entries.length === 0 ? (
        <p className="mt-3 text-sm text-muted-foreground">
          You skipped every reflection this time. Next run, the two minutes after each day are where
          most of the learning happens.
        </p>
      ) : (
        <ol className="mt-4 space-y-4">
          {entries.map((j) => {
            const ch = world.chapters[j.chapter];
            return (
              <li key={j.chapter} className="rounded-xl border border-white/10 bg-black/25 p-4">
                <div className="flex items-center justify-between">
                  <span className="hud-label text-[0.72rem] text-gold-soft">
                    {ch?.day.split(" · ")[0]} · {ch?.title}
                  </span>
                  {j.mood && (
                    <span className="text-[0.84rem] text-muted-foreground">
                      felt {j.mood.toLowerCase()}
                    </span>
                  )}
                </div>
                <div className="mt-2 flex flex-wrap gap-2">
                  {Object.entries(j.ratings).map(([cap, r]) => (
                    <span
                      key={cap}
                      className="rounded-full border border-white/10 px-2.5 py-0.5 text-[0.82rem] text-ivory/85"
                    >
                      {CAPABILITIES[cap as keyof typeof CAPABILITIES].label}: self {r}/5
                    </span>
                  ))}
                </div>
                {j.change && <p className="mt-2 text-[0.85rem] text-ivory/90">“{j.change}”</p>}
                {j.answers?.map((x) => (
                  <div key={x.q} className="mt-2">
                    <p className="text-[0.8rem] text-muted-foreground">{x.q}</p>
                    <p className="text-[0.85rem] text-ivory/90">“{x.a}”</p>
                  </div>
                ))}
                {j.commitment && (
                  <p className="mt-1 text-[0.85rem] text-gold-soft">→ {j.commitment}</p>
                )}
                {j.coachReply && (
                  <p className="mt-2 text-[0.88rem] text-muted-foreground">Coach: {j.coachReply}</p>
                )}
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}

/** Tells the player this run joined their profile, and which skills moved since last time. */
function ProfileNote({ s, onOpen }: { s: GameState; onOpen: () => void }) {
  const [info, setInfo] = useState<{
    count: number;
    compared: boolean;
    changes: LevelChange[];
  } | null>(null);
  useEffect(() => {
    // Built from this run directly: the profile write may land after this first render.
    const run = profileRunOf(s);
    const runs = [run, ...loadProfile().filter((r) => r.id !== run.id)];
    setInfo({
      count: runs.length,
      // Older runs saved before the profile existed carry no skill detail to compare with.
      compared: runs.some((r) => r.id !== run.id && Object.keys(r.skills).length > 0),
      changes: changesSincePrevious(runs, run.id),
    });
  }, [s]);
  if (!info) return null;
  return (
    <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-gold/30 bg-gold/5 p-4">
      <div className="flex items-start gap-3">
        <UserRound className="mt-0.5 h-4 w-4 shrink-0 text-gold" />
        <div className="text-[0.88rem] leading-snug">
          <div className="font-semibold text-ivory">
            Added to your profile · mission {info.count}
          </div>
          {info.changes.length ? (
            <div className="mt-0.5 text-ivory/80">
              Since last time:{" "}
              {info.changes.map((c, i) => (
                <span key={c.cap}>
                  {i > 0 && ", "}
                  <span className={c.up ? "text-rise" : "text-fall"}>
                    {c.label} {c.up ? "up" : "down"} to {c.to}
                  </span>
                </span>
              ))}
              .
            </div>
          ) : (
            <div className="mt-0.5 text-muted-foreground">
              {info.compared
                ? "No skill changed level since your last mission."
                : "Play again to see how your skills change from mission to mission."}
            </div>
          )}
        </div>
      </div>
      <HudButton
        onClick={onOpen}
        className="rounded-full border border-gold/60 px-4 py-1.5 text-[0.82rem] text-gold hover:bg-gold/10"
      >
        Open your profile
      </HudButton>
    </div>
  );
}

/** Downloads the mission report as a PDF (components/summit/report.ts). */
function ReportDownload({ s }: { s: GameState }) {
  const [busy, setBusy] = useState(false);
  return (
    <HudButton
      sound="open"
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        try {
          const { downloadMissionReport } = await import("./report");
          await downloadMissionReport(s, loadPlayer()?.name ?? "Player");
        } catch (e) {
          console.error(e);
          window.alert("Sorry, the report couldn't be made. Try again in a moment.");
        } finally {
          setBusy(false);
        }
      }}
      className="flex items-center gap-2 rounded-full border border-gold/70 px-5 py-2.5 text-gold hover:bg-gold/10 disabled:opacity-50"
    >
      <Download className="h-4 w-4" />
      <span className="hud-label text-xs font-semibold">{busy ? "Preparing…" : "Download your report (PDF)"}</span>
    </HudButton>
  );
}


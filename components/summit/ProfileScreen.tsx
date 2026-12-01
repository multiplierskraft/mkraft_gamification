import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Award,
  Minus,
  Sprout,
  Trash2,
  UserRound,
} from "lucide-react";
import { loadMedallionStorage, saveMedallionStorage, type MedallionStorage } from "@/components/summit/storage";
import Link from "next/link";
import { useEffect, useState } from "react";

import { ContourField } from "@/components/summit/ContourField";
import {
  fmtDuration,
} from "@/engine/summit/engine";
import {
  clearProfile,
  loadMyceliaRuns,
  loadProfile,
  selfGaps,
  skillTrends,
  summarise,
  type MyceliaRun,
  type ProfileRun,
  type SkillTrend,
} from "@/components/summit/profile";
import { CORE_CAPABILITIES } from "@/engine/summit/world";
import { getWorld, WORLD_LIST } from "@/engine/summit/worlds";
import { cn } from "@/lib/utils";

import { HudButton, METRIC_KEYS, Ornament } from "./meta";
import { MedallionShowcase } from "./Medallions";


/** The player's leadership profile across every finished run on this device. */
export function ProfileScreen({ onClose }: { onClose: () => void }) {
  const [runs, setRuns] = useState<ProfileRun[] | null>(null);
  const [grove, setGrove] = useState<MyceliaRun[]>([]);
  const [medallions, setMedallions] = useState<MedallionStorage>({ unlocked: [], equipped: null });
  const [confirm, setConfirm] = useState(false);
  useEffect(() => {
    setRuns(loadProfile());
    setGrove(loadMyceliaRuns());
    setMedallions(loadMedallionStorage());
  }, []);

  useEffect(() => {
    const key = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [onClose]);

  if (!runs) return null;
  const sum = summarise(runs, grove);
  // The core eight always show; Mycelia's skills join once a level has observed them.
  const trends = skillTrends(runs, grove).filter(
    (t) => CORE_CAPABILITIES.includes(t.cap) || t.history.length > 0,
  );
  const latestRated = runs.find((r) => r.baseline && Object.keys(r.skills).length);
  const gaps = latestRated ? selfGaps(latestRated).slice(0, 3) : [];
  const commitments = runs.flatMap((r) =>
    r.commitments.map((c) => ({ ...c, run: r, key: `${r.id}-${c.day}` })),
  );

  return (
    <div
      className="fixed inset-0 z-[70] overflow-y-auto bg-background animate-fade-in"
      role="dialog"
      aria-label="Your leadership profile"
    >
      <ContourField />
      <div className="relative z-10 mx-auto max-w-5xl px-5 pb-16 pt-6">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <HudButton
            onClick={onClose}
            className="flex items-center gap-1.5 rounded-lg border border-gold/40 bg-gold/10 px-3 py-1.5 text-xs text-gold hover:bg-gold/20"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span className="font-mono uppercase tracking-wider">Back</span>
          </HudButton>
          <span className="text-[0.8rem] text-muted-foreground">Stored on this device only</span>
        </header>

        <div className="mt-6 flex items-center gap-3">
          <span className="hud-medallion grid h-12 w-12 place-items-center text-gold">
            <UserRound className="h-5 w-5" />
          </span>
          <div>
            <div className="eyebrow text-gold">Your leadership profile</div>
            <h1 className="font-display text-4xl leading-tight text-ivory">
              {runs.length
                ? `${runs.length} mission${runs.length === 1 ? "" : "s"} completed`
                : grove.length
                  ? `${grove.length} Tree of Life level${grove.length === 1 ? "" : "s"} played`
                  : "No missions completed yet"}
            </h1>
          </div>
        </div>

        {!runs.length ? (
          <>
            <p className="mt-6 max-w-xl text-[0.95rem] leading-relaxed text-ivory/80">
              Finish a mission and reach the debrief. Your skills, endings and commitments will
              collect here, run after run, so you can see how your leadership changes over time.
            </p>
            {grove.length > 0 && <MyceliaSection runs={grove} />}
          </>
        ) : (
          <>
            {/* At a glance */}
            <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <Tile label="Full successes" value={`${sum.fullSuccesses} of ${sum.missions}`} />
              <Tile label="Time in missions" value={fmtDuration(sum.totalMs)} />
              <Tile
                label="Most consistent strength"
                value={sum.strongest?.label ?? "Not enough data"}
                note={sum.strongest ? `average ${sum.strongest.average}` : undefined}
              />
              <Tile
                label="Room to grow"
                value={sum.growth?.label ?? "Not enough data"}
                note={sum.growth ? `average ${sum.growth.average}` : undefined}
              />
            </div>

            {/* Skills over time */}
            <section className="hud-panel mt-6 rounded-2xl p-5">
              <Ornament>Your skills over time</Ornament>
              <p className="mt-3 text-[0.84rem] text-muted-foreground">
                Each dot is one mission or grove level, oldest on the left. Scores come from the
                decisions you made, not from how you rated yourself.
              </p>
              <div className="mt-4 overflow-x-auto">
                <table className="w-full min-w-[560px] text-left text-[0.88rem]">
                  <thead className="text-[0.75rem] uppercase tracking-wide text-muted-foreground">
                    <tr>
                      <th className="py-2 font-medium">Skill</th>
                      <th className="py-2 font-medium">Latest level</th>
                      <th className="py-2 font-medium">Since last time</th>
                      <th className="py-2 font-medium">History</th>
                      <th className="py-2 text-right font-medium">Times seen</th>
                    </tr>
                  </thead>
                  <tbody>
                    {trends.map((t) => (
                      <tr key={t.cap} className="border-t border-white/10">
                        <td className="py-2.5 text-ivory">{t.label}</td>
                        <td className="py-2.5">
                          {t.latest ? (
                            <span className="text-ivory/90">
                              {t.latest.level}{" "}
                              <span className="font-mono text-[0.78rem] text-muted-foreground">
                                {t.latest.score}
                              </span>
                            </span>
                          ) : (
                            <span className="text-muted-foreground">Not observed yet</span>
                          )}
                        </td>
                        <td className="py-2.5">
                          <Change t={t} />
                        </td>
                        <td className="py-2.5">
                          <Spark values={t.history} />
                        </td>
                        <td className="py-2.5 text-right font-mono text-muted-foreground">
                          {t.history.length}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            <div className="mt-6 grid gap-6 lg:grid-cols-2">
              {/* Self vs observed */}
              <section className="hud-panel rounded-2xl p-5">
                <Ornament>How you see yourself</Ornament>
                {gaps.length ? (
                  <>
                    <p className="mt-3 text-[0.84rem] text-muted-foreground">
                      From your latest mission: your rating before Day 1 next to what your decisions
                      showed. The biggest gaps are the most useful.
                    </p>
                    <ul className="mt-3 space-y-2.5">
                      {gaps.map((g) => (
                        <li key={g.cap} className="text-[0.88rem] leading-snug">
                          <span className="font-semibold text-ivory">{g.label}:</span>{" "}
                          <span className="text-ivory/85">
                            you rated yourself {g.self}/5;{" "}
                            {Math.abs(g.gap) < 12
                              ? "your decisions matched that."
                              : g.gap > 0
                                ? "your decisions showed less than that."
                                : "your decisions showed more than that."}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </>
                ) : (
                  <p className="mt-3 text-[0.86rem] text-muted-foreground">
                    Rate yourself at the start of a mission to see how your view of yourself
                    compares with your decisions.
                  </p>
                )}
              </section>

              {/* Best per world */}
              <section className="hud-panel rounded-2xl p-5">
                <Ornament>Best result in each mission</Ornament>
                <ul className="mt-3 space-y-2.5">
                  {WORLD_LIST.map((w) => {
                    const r = sum.bestByWorld[w.id];
                    return (
                      <li key={w.id} className="flex items-baseline justify-between gap-3">
                        <span className="text-[0.88rem] text-ivory">{w.title}</span>
                        <span
                          className={cn(
                            "text-right text-[0.84rem]",
                            !r
                              ? "text-muted-foreground"
                              : r.outcome === "summit"
                                ? "text-gold"
                                : r.outcome === "retreat"
                                  ? "text-fall"
                                  : "text-ivory/85",
                          )}
                        >
                          {r
                            ? `${w.outcomes[r.outcome ?? "retreat"].title} · health ${r.health}`
                            : "Not played yet"}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              </section>
            </div>

            {/* Commitments */}
            <section className="hud-panel mt-6 rounded-2xl p-5">
              <Ornament>What you said you'd try at work</Ornament>
              {commitments.length ? (
                <ul className="mt-3 space-y-2">
                  {commitments.slice(0, 12).map((c) => (
                    <li key={c.key} className="text-[0.88rem] leading-snug">
                      <span className="text-ivory/90">
                        “I will use {c.skill ? c.skill.toLowerCase() : "it"} when{" "}
                        {c.text.replace(/^…\s*/, "")}”
                      </span>{" "}
                      <span className="text-[0.78rem] text-muted-foreground">
                        {getWorld(c.run.world).title}, Day {c.day} ·{" "}
                        {new Date(c.run.endedAt).toLocaleDateString()}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-3 text-[0.86rem] text-muted-foreground">
                  Commitments you write in the end-of-day reflection will collect here.
                </p>
              )}
            </section>

            {grove.length > 0 && <MyceliaSection runs={grove} />}

            {/* Cosmetic HUD Medallions */}
            <section className="hud-panel mt-6 rounded-2xl p-5">
              <div className="flex items-baseline justify-between gap-2">
                <Ornament>HUD Medallions</Ornament>
                <span className="hud-num text-xs text-gold-soft">
                  {medallions.unlocked.length} / 8 unlocked
                </span>
              </div>
              <p className="mt-2 text-[0.84rem] text-muted-foreground">
                Cosmetic badges earned from simulation milestones. Equip one to style the central
                HUD dial across missions.
              </p>
              <div className="mt-4">
                <MedallionShowcase
                  unlockedIds={medallions.unlocked}
                  equippedId={medallions.equipped}
                  onEquip={(id) => {
                    const next = { ...medallions, equipped: id };
                    saveMedallionStorage(next);
                    setMedallions(next);
                  }}
                />
              </div>
            </section>

            {/* History */}
            <section className="hud-panel mt-6 rounded-2xl p-5">
              <Ornament>Mission history</Ornament>
              <ul className="mt-3 space-y-3">
                {runs.map((r) => {
                  const w = getWorld(r.world);
                  const top = Object.entries(r.skills).sort((a, b) => b[1]!.score - a[1]!.score)[0];
                  return (
                    <li key={r.id} className="rounded-lg border border-white/10 p-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span
                          className={cn(
                            "hud-label text-sm",
                            r.outcome === "summit"
                              ? "text-gold"
                              : r.outcome === "retreat"
                                ? "text-fall"
                                : "text-ivory",
                          )}
                        >
                          {w.outcomes[r.outcome ?? "retreat"].title}
                        </span>
                        <span className="font-mono text-[0.72rem] text-muted-foreground">
                          {new Date(r.endedAt).toLocaleDateString()} · {fmtDuration(r.activeMs)}
                        </span>
                      </div>
                      <div className="mt-1 text-[0.84rem] text-muted-foreground">
                        <span className="text-gold-soft">{w.title}</span>
                        {r.leader && <> · as {r.leader}</>}
                        {r.crew && <> · crew mode</>}
                        {r.earlyEnd && <> · ended on Day {r.daysPlayed}</>}
                        {top && (
                          <>
                            {" "}
                            · Strongest:{" "}
                            <span className="text-ivory">
                              {trends.find((t) => t.cap === top[0])?.label}
                            </span>
                          </>
                        )}
                      </div>
                      <div className="mt-1 font-mono text-[0.72rem] text-muted-foreground">
                        Health {r.health} ·{" "}
                        {METRIC_KEYS.map((k) => `${w.metrics[k].short} ${r.metrics[k]}`).join(
                          " · ",
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            </section>

            <div className="mt-6 flex flex-wrap items-center justify-between gap-3 text-[0.8rem] text-muted-foreground">
              <span>
                Kept in this browser. Clearing site data, a private window or another device starts
                a fresh profile.
              </span>
              <HudButton
                onClick={() => {
                  if (!confirm) return setConfirm(true);
                  clearProfile();
                  setRuns([]);
                  setGrove([]);
                  setMedallions({ unlocked: [], equipped: null });
                  setConfirm(false);
                }}
                className={cn(
                  "flex items-center gap-1.5 rounded-full border px-3 py-1.5",
                  confirm
                    ? "border-fall/60 bg-fall/10 text-fall"
                    : "border-white/15 hover:border-fall/50 hover:text-fall",
                )}
              >
                <Trash2 className="h-3.5 w-3.5" />
                {confirm ? "Tap again to delete your profile" : "Clear profile"}
              </HudButton>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

function Tile({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="hud-panel rounded-xl p-4">
      <div className="eyebrow text-gold-soft">{label}</div>
      <div className="mt-1 font-display text-xl leading-tight text-ivory">{value}</div>
      {note && <div className="mt-0.5 text-[0.78rem] text-muted-foreground">{note}</div>}
    </div>
  );
}

function Change({ t }: { t: SkillTrend }) {
  if (t.change === undefined)
    return <span className="text-[0.82rem] text-muted-foreground">One mission so far</span>;
  const Icon = t.change > 2 ? ArrowUp : t.change < -2 ? ArrowDown : Minus;
  return (
    <span
      className={cn(
        "flex items-center gap-1 text-[0.84rem]",
        t.change > 2 ? "text-rise" : t.change < -2 ? "text-fall" : "text-muted-foreground",
      )}
    >
      <Icon className="h-3.5 w-3.5" />
      {t.change > 0 ? "+" : ""}
      {t.change}
    </span>
  );
}

/** A small line of scores (0–100), one dot per mission. */
function Spark({ values }: { values: number[] }) {
  if (!values.length) return <span className="text-muted-foreground">—</span>;
  const w = 112,
    h = 26,
    step = values.length > 1 ? (w - 8) / (values.length - 1) : 0;
  const pts = values.map((v, i) => [4 + i * step, h - 3 - ((h - 6) * v) / 100] as const);
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} aria-label={`Scores: ${values.join(", ")}`}>
      <line x1="0" x2={w} y1={h / 2} y2={h / 2} stroke="currentColor" strokeOpacity="0.12" />
      {pts.length > 1 && (
        <polyline
          points={pts.map((p) => p.join(",")).join(" ")}
          fill="none"
          stroke="var(--gold)"
          strokeWidth="1.5"
        />
      )}
      {pts.map(([x, y], i) => (
        <circle key={i} cx={x} cy={y} r={i === pts.length - 1 ? 3 : 2} className="fill-gold" />
      ))}
    </svg>
  );
}

const ENDING_TITLE = {
  bloom: "Heartwood Blooms",
  flicker: "The Heartwood Recovers",
  dark: "The Heartwood Withers",
};

/** Mycelia: the real-time grove game. Its own score, kept beside the missions. */
function MyceliaSection({ runs }: { runs: MyceliaRun[] }) {
  const finished = runs.filter((r) => r.ending);
  // Runs before Heartwood Health kept a Grove Score instead; only health counts now.
  const healths = finished.map((r) => r.health).filter((h): h is number => h !== undefined);
  const best = healths.length ? Math.max(...healths) : undefined;
  const badges = Array.from(new Set(runs.flatMap((r) => r.badges)));
  const safety = [...runs]
    .reverse()
    .map((r) => r.safety)
    .filter((x): x is number => x !== undefined);
  const reflections = runs.filter((r) => r.reflection).slice(0, 3);
  return (
    <section className="hud-panel mt-6 rounded-2xl p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Ornament>Tree of Life: The Trust Grove</Ornament>
        <Link
          href="/grove"
          className="flex items-center gap-1.5 rounded-full border border-gold/40 px-3 py-1 text-[0.8rem] text-gold hover:bg-gold/10"
        >
          <Sprout className="h-3.5 w-3.5" /> Play
        </Link>
      </div>
      <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Tile label="Levels played" value={`${runs.length}`} />
        <Tile
          label="Runs finished"
          value={`${finished.length}`}
          note={
            finished[0]?.ending
              ? `latest: ${ENDING_TITLE[finished[0].ending]}`
              : "reach Level 5 to finish"
          }
        />
        <Tile label="Best Heartwood health" value={best === undefined ? "—" : `${best} / 100`} />
        <Tile
          label="Badges"
          value={`${badges.length} of 5`}
          note={badges.join(", ") || undefined}
        />
      </div>
      {safety.length > 0 && (
        <div className="mt-4 flex flex-wrap items-center gap-3 text-[0.84rem] text-muted-foreground">
          <span>Psychological safety in the council, over time</span>
          <Spark values={safety} />
        </div>
      )}
      {reflections.length > 0 && (
        <div className="mt-4">
          <div className="eyebrow text-gold-soft">From your Spore Log</div>
          <ul className="mt-2 space-y-2">
            {reflections.map((r) => (
              <li key={r.id} className="text-[0.9rem] leading-snug text-ivory/90">
                “{r.reflection}”{" "}
                <span className="text-[0.78rem] text-muted-foreground">
                  Level {r.level} · {new Date(r.endedAt).toLocaleDateString()}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
      <ul className="mt-4 space-y-2">
        {runs.slice(0, 8).map((r) => (
          <li
            key={r.id}
            className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-white/10 px-3 py-2 text-[0.84rem]"
          >
            <span
              className={cn("hud-label text-sm", r.outcome === "won" ? "text-gold" : "text-ivory")}
            >
              Level {r.level} · {r.name ?? "Safe Soil"}
              {r.ending ? ` · ${ENDING_TITLE[r.ending]}` : ""}
            </span>
            <span className="flex items-center gap-3 text-muted-foreground">
              {r.badges.length > 0 && (
                <Award className="h-4 w-4 text-gold" aria-label={r.badges.join(", ")} />
              )}
              <span className="font-mono">
                {r.summary ? `${r.summary} · ` : ""}
                {r.points} pts · {new Date(r.endedAt).toLocaleDateString()}
              </span>
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

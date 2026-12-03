"use client";

/**
 * Admin tabs for the mission games (The Summit Window, Orbital Horizon): overview with AI spend,
 * runs, one run in full, the leaderboard and the CSV export. The run detail reads the engine's
 * own world data, so every id shows as the name the player saw (crew, tasks, crises, metrics).
 */
import { useState } from "react";

import { chapterOf, fingerprint, fmtDuration, W } from "@/engine/summit/engine";
import { MEDALLIONS } from "@/engine/summit/medallions";
import type { MissionGame } from "@/engine/summit/sync";
import type { GameState, MetricKey } from "@/engine/summit/types";
import { getWorld } from "@/engine/summit/worlds";
import { MISSION_GAMES } from "@/engine/summit/sync";

import { adminApi, adminDownload, saveJson, useAdmin } from "./api";
import { OrgPicker } from "./orgs";
import { Button, Card, Loading, Pager, Stat, Table, Td, cx, inputCls, pct, when } from "./ui";

export const GAME_NAMES: Record<MissionGame, string> = { summit: "The Summit Window", orbit: "Orbital Horizon" };
const worldOf = (game: MissionGame) => getWorld(MISSION_GAMES[game]);

/** Opus 5.5 list prices per million tokens: input, cached read, output (estimates only). */
const PRICE = { input: 4, cached: 0.4, output: 20 };
type Tokens = { input: number; cached: number; output: number };
const dollars = (t: Tokens) => (t.input * PRICE.input + t.cached * PRICE.cached + t.output * PRICE.output) / 1e6;
const money = (v: number) => (v < 0.01 && v > 0 ? "<$0.01" : `$${v.toFixed(2)}`);
const k = (v: number) => (v >= 10_000 ? `${Math.round(v / 1000)}k` : v.toLocaleString());

const STATUS_LABEL: Record<string, string> = { active: "active", complete: "finished", abandoned: "abandoned" };

function useLeaderName(game: MissionGame) {
  const w = worldOf(game);
  return (id: string | null) => (id ? (w.leaderOptions?.find((o) => o.id === id)?.name ?? id) : "—");
}

function outcomeTitle(game: MissionGame, o: string | null) {
  if (!o) return "—";
  return worldOf(game).outcomes[o as "summit" | "partial" | "retreat"]?.title ?? o;
}

// ── Overview ─────────────────────────────────────────────────────────────────

type AiTotals = Tokens & { calls: number; failed: number; avgMs: number };
type MStats = {
  runs: Record<string, number>;
  outcomes: { outcome: string; runs: number }[];
  leaders: { leader: string; runs: number }[];
  phases: { phase: string; chapter: number; runs: number }[];
  players: number;
  activeLast7Days: number;
  talkTurns: number;
  avgMinutes: number;
  days: { day: number; started: number; finished: number; avgMinutes: number }[];
  ai: { all: AiTotals; last7Days: AiTotals };
  recent: { id: string; player: string; status: string; phase: string; chapter: number; updatedAt: string }[];
};

export function MissionOverview({ game, openRun }: { game: MissionGame; openRun: (id: string) => void }) {
  const { data, error, reload, loading } = useAdmin<MStats>(`/missions/${game}/stats`);
  const leaderName = useLeaderName(game);
  const w = worldOf(game);
  if (!data) return <Loading error={error} />;
  const total = Object.values(data.runs).reduce((a, b) => a + b, 0);
  const finished = data.runs.complete ?? 0;
  const ai = data.ai;
  return (
    <div className="space-y-5">
      <div className="flex justify-end">
        <Button kind="quiet" onClick={reload} disabled={loading}>
          ↻ Refresh
        </Button>
      </div>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Players" value={data.players} hint={`${data.activeLast7Days} played in the last 7 days`} />
        <Stat
          label="Runs"
          value={total}
          hint={`${data.runs.active ?? 0} active · ${finished} finished · ${data.runs.abandoned ?? 0} abandoned`}
        />
        <Stat
          label="Outcomes"
          value={finished}
          hint={data.outcomes.map((o) => `${outcomeTitle(game, o.outcome)} ${pct(o.runs, finished)}`).join(" · ") || "No finished runs yet"}
        />
        <Stat label="Average play time" value={finished ? `${data.avgMinutes} min` : "—"} hint="Finished runs, active time only" />
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <Card title={`${w.conversationName ?? "1:1"} talks and AI spend`}>
          <div className="grid grid-cols-2 gap-3 text-sm">
            {(
              [
                ["Last 7 days", ai.last7Days],
                ["All time", ai.all],
              ] as const
            ).map(([label, t]) => (
              <div key={label} className="rounded-xl bg-white/[0.04] p-3">
                <div className="text-xs text-white/45">{label}</div>
                <div className="text-xl font-semibold tabular-nums">≈ {money(dollars(t))}</div>
                <div className="mt-1 text-xs text-white/55">
                  {t.calls} calls{t.failed ? ` (${t.failed} fell back to offline replies)` : ""} · avg {(t.avgMs / 1000).toFixed(1)} s
                </div>
                <div className="text-xs text-white/45">
                  in {k(t.input)} · cached {k(t.cached)} ({pct(t.cached, t.cached + t.input)}) · out {k(t.output)}
                </div>
              </div>
            ))}
          </div>
          <p className="mt-3 text-xs text-white/45">
            {data.talkTurns} messages in all. Costs are estimates at Opus 5.5 list prices (${PRICE.input} / ${PRICE.cached} cached / ${PRICE.output} per million tokens).
          </p>
        </Card>
        <Card title="Where active players are">
          {data.phases.length ? (
            <Table head={["Day", "Screen", "Players"]}>
              {data.phases
                .sort((a, b) => a.chapter - b.chapter)
                .map((p) => (
                  <tr key={`${p.chapter}-${p.phase}`}>
                    <Td>{w.chapters[p.chapter]?.day.split(" · ")[0] ?? p.chapter + 1}</Td>
                    <Td className="text-white/70">{p.phase.replace("_", " ")}</Td>
                    <Td>{p.runs}</Td>
                  </tr>
                ))}
            </Table>
          ) : (
            <p className="text-sm text-white/45">Nobody is mid-run.</p>
          )}
          {data.leaders.length > 0 && (
            <p className="mt-3 text-xs text-white/55">
              {w.leaderTitle ?? "Leader"} chosen: {data.leaders.map((l) => `${leaderName(l.leader)} ${l.runs}`).join(" · ")}
            </p>
          )}
        </Card>
      </div>

      <Card title="Progress by day" right={<span className="text-xs text-white/45">Runs that reached each day, and finished it</span>}>
        {data.days.length ? (
          <Table head={["Day", "Reached", "Finished", "Finished share", "Average time in the day"]}>
            {data.days.map((d) => (
              <tr key={d.day}>
                <Td>
                  {w.chapters[d.day]?.day.split(" · ")[0] ?? `Day ${d.day + 1}`}
                  <span className="ml-2 text-white/45">{w.chapters[d.day]?.title}</span>
                </Td>
                <Td>{d.started}</Td>
                <Td>{d.finished}</Td>
                <Td>
                  <div className="flex items-center gap-2">
                    <div className="h-1.5 w-24 rounded-full bg-white/10">
                      <div className="h-full rounded-full bg-[#bfeec4]/70" style={{ width: pct(d.finished, d.started) }} />
                    </div>
                    <span className="text-white/60">{pct(d.finished, d.started)}</span>
                  </div>
                </Td>
                <Td className="text-white/70">{d.finished ? `${d.avgMinutes} min` : "—"}</Td>
              </tr>
            ))}
          </Table>
        ) : (
          <p className="text-sm text-white/45">No days played yet.</p>
        )}
      </Card>

      <Card title="Latest activity">
        <Table head={["Updated", "Player", "Status", "Where", ""]}>
          {data.recent.map((r) => (
            <tr key={r.id} className="cursor-pointer hover:bg-white/[0.03]" onClick={() => openRun(r.id)}>
              <Td className="whitespace-nowrap text-white/60">{when(r.updatedAt)}</Td>
              <Td>{r.player}</Td>
              <Td>{STATUS_LABEL[r.status]}</Td>
              <Td className="text-white/70">
                Day {r.chapter + 1} · {r.phase.replace("_", " ")}
              </Td>
              <Td>
                <span className="text-[#bfeec4]">Open →</span>
              </Td>
            </tr>
          ))}
        </Table>
      </Card>
    </div>
  );
}

// ── Runs ─────────────────────────────────────────────────────────────────────

type MRunRow = {
  id: string;
  player: string;
  email: string | null;
  org: string | null;
  daysDone: number;
  status: string;
  mode: string;
  phase: string;
  chapter: number;
  leader: string | null;
  outcome: string | null;
  actions: number;
  talkTurns: number;
  activeMs: number;
  startedAt: string;
  finishedAt: string | null;
};

/** How many of the mission's days a run finished, as dots. */
function DayDots({ done, total }: { done: number; total: number }) {
  return (
    <span className="inline-flex items-center gap-1" title={`${done} of ${total} days finished`}>
      {Array.from({ length: total }, (_, i) => (
        <span key={i} className={cx("h-2 w-2 rounded-full", i < done ? "bg-[#bfeec4]" : "bg-white/15")} />
      ))}
    </span>
  );
}

export function MissionRuns({
  game,
  search: initial,
  org: initialOrg = "",
  openRun,
}: {
  game: MissionGame;
  search: string;
  org?: string;
  openRun: (id: string) => void;
}) {
  const [status, setStatus] = useState("");
  const [org, setOrg] = useState(initialOrg);
  const [q, setQ] = useState(initial);
  const [search, setSearch] = useState(initial);
  const [offset, setOffset] = useState(0);
  const limit = 50;
  const leaderName = useLeaderName(game);
  const hasLeaders = Boolean(worldOf(game).leaderOptions?.length);
  const { data, last, error } = useAdmin<{ total: number; rows: MRunRow[] }>(
    `/missions/${game}/runs?status=${status}&org=${org}&q=${encodeURIComponent(search)}&limit=${limit}&offset=${offset}`,
  );
  const shown = data ?? last;
  return (
    <Card
      title={`${GAME_NAMES[game]}: runs`}
      right={
        <form
          className="flex flex-wrap gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            setOffset(0);
            setSearch(q.trim());
          }}
        >
          <select
            className={inputCls}
            value={status}
            onChange={(e) => {
              setOffset(0);
              setStatus(e.target.value);
            }}
          >
            <option value="">Any status</option>
            <option value="active">Active</option>
            <option value="complete">Finished</option>
            <option value="abandoned">Abandoned</option>
          </select>
          <OrgPicker
            value={org}
            onChange={(v) => {
              setOffset(0);
              setOrg(v);
            }}
          />
          <input className={inputCls} placeholder="Name, email or run id" value={q} onChange={(e) => setQ(e.target.value)} />
          <Button type="submit">Search</Button>
        </form>
      }
    >
      {!shown ? (
        <Loading error={error} />
      ) : (
        <>
          <Table
            head={[
              "Started",
              "Player",
              "Organisation",
              "Status",
              "Progress",
              "Where",
              ...(hasLeaders ? [worldOf(game).leaderTitle ?? "Leader"] : []),
              "Outcome",
              "Talks",
              "Time",
              "",
            ]}
          >
            {shown.rows.map((r) => (
              <tr key={r.id} className="cursor-pointer hover:bg-white/[0.03]" onClick={() => openRun(r.id)}>
                <Td className="whitespace-nowrap text-white/60">{when(r.startedAt)}</Td>
                <Td>
                  {r.player}
                  {r.mode === "crew" && <span className="ml-2 text-xs text-white/45">crew</span>}
                  {r.email && <div className="text-xs text-white/45">{r.email}</div>}
                </Td>
                <Td className="text-white/70">{r.org ?? <span className="text-white/35">—</span>}</Td>
                <Td>{STATUS_LABEL[r.status]}</Td>
                <Td>
                  <DayDots done={r.daysDone} total={worldOf(game).chapters.length} />
                </Td>
                <Td className="whitespace-nowrap text-white/70">
                  Day {r.chapter + 1} · {r.phase.replace("_", " ")}
                </Td>
                {hasLeaders && <Td className="text-white/70">{leaderName(r.leader)}</Td>}
                <Td>{outcomeTitle(game, r.outcome)}</Td>
                <Td>{r.talkTurns}</Td>
                <Td className="whitespace-nowrap text-white/60">{fmtDuration(r.activeMs)}</Td>
                <Td>
                  <span className="text-[#bfeec4]">Open →</span>
                </Td>
              </tr>
            ))}
          </Table>
          <Pager total={shown.total} offset={offset} limit={limit} onChange={setOffset} />
        </>
      )}
    </Card>
  );
}

// ── One run ──────────────────────────────────────────────────────────────────

type Talk = {
  id: string;
  charId: string;
  meeting: number;
  turn: number;
  message: string;
  source: string;
  used: boolean;
  at: string;
  reply: { text: string; tip: string; tags: { label: string; category: string }[] };
};
type MDay = {
  day: number;
  startedAt: string;
  finishedAt: string | null;
  activeMsStart: number;
  activeMsEnd: number | null;
  metrics: Record<MetricKey, number> | null;
  objectivesMet: number | null;
  crisisChoice: string | null;
  jobsDone: number | null;
  jobsSlipped: number | null;
};
type MDetail = {
  run: MRunRow & { gameId: MissionGame; seed: number; updatedAt: string };
  days: MDay[];
  player: string;
  email: string | null;
  org: string | null;
  state: GameState;
  talks: Talk[];
  ai: Tokens & { calls: number };
  actions: Record<string, number>;
};

const GOOD_TAGS = new Set(["empathy", "safety", "constructive"]);

function Tile({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="rounded-xl bg-white/[0.04] p-3">
      <div className="text-xs text-white/45">{label}</div>
      <div className="font-semibold">{value}</div>
    </div>
  );
}

/** The player's report as a PDF: the same one they download from their debrief. */
function ReportButton({ d }: { d: MDetail }) {
  const [busy, setBusy] = useState(false);
  return (
    <Button
      kind="primary"
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        try {
          const { downloadMissionReport } = await import("@/components/summit/report");
          await downloadMissionReport(d.state, d.player);
        } catch (e) {
          window.alert((e as Error).message);
        } finally {
          setBusy(false);
        }
      }}
    >
      {busy ? "Preparing…" : "Download report (PDF)"}
    </Button>
  );
}

export function MissionRunDetail({ id, onClose }: { id: string; onClose: () => void }) {
  const { data, error, reload } = useAdmin<MDetail>(`/missions/runs/${id}`);
  const [words, setWords] = useState(false);
  const [log, setLog] = useState(false);
  const game = data?.run.gameId;

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/60" onClick={onClose}>
      <aside
        className="h-full w-full max-w-4xl overflow-y-auto border-l border-white/10 bg-[#0d1514] p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="text-xs uppercase tracking-wide text-white/45">{game ? GAME_NAMES[game] : "Run"}</div>
            <h2 className="text-xl font-semibold">
              {data?.player ?? "…"}
              {data?.org && <span className="ml-2 text-sm font-normal text-white/55">{data.org}</span>}
            </h2>
            {data?.email && <div className="text-sm text-white/55">{data.email}</div>}
            <div className="font-mono text-xs text-white/40">{id}</div>
          </div>
          <div className="flex flex-wrap gap-2">
            {data && <ReportButton d={data} />}
            {data && <Button onClick={() => saveJson(data, `${data.run.gameId}-run-${id.slice(0, 8)}.json`)}>Download JSON</Button>}
            {data?.run.status === "active" && (
              <Button
                kind="danger"
                onClick={async () => {
                  if (!window.confirm(`End ${data.player}'s run? They can start a new one; this one can't be continued.`)) return;
                  await adminApi("POST", `/missions/runs/${id}/abandon`).catch((e: Error) => window.alert(e.message));
                  reload();
                }}
              >
                End this run
              </Button>
            )}
            <Button kind="quiet" onClick={onClose}>
              ✕
            </Button>
          </div>
        </div>
        {!data ? <Loading error={error} /> : <RunBody d={data} words={words} setWords={setWords} log={log} setLog={setLog} />}
      </aside>
    </div>
  );
}

function RunBody({
  d,
  words,
  setWords,
  log,
  setLog,
}: {
  d: MDetail;
  words: boolean;
  setWords: (v: boolean) => void;
  log: boolean;
  setLog: (v: boolean) => void;
}) {
  const s = d.state;
  const w = W(s);
  const game = d.run.gameId;
  const crewName = (cid: string) => w.characters.find((c) => c.id === cid)?.name ?? cid;
  const ownerName = (o: string | null) => (!o ? "nobody" : o === "you" ? "you" : crewName(o));
  const fp = fingerprint(s).filter((r) => r.level !== "Not observed");
  const day = s.chapter < w.chapters.length ? chapterOf(s) : null;
  const leader = w.leaderOptions?.find((o) => o.id === s.leader);
  const medal = (mid: string) => MEDALLIONS.find((m) => m.id === mid)?.title ?? mid;
  const meetings = new Map<string, Talk[]>();
  for (const t of d.talks) {
    const key = `${t.charId}#${t.meeting}`;
    meetings.set(key, [...(meetings.get(key) ?? []), t]);
  }
  const actions = Object.values(d.actions).reduce((a, b) => a + b, 0);

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-3 text-sm md:grid-cols-4">
        <Tile label="Status" value={STATUS_LABEL[d.run.status]} />
        <Tile label="Where" value={`${day?.day.split(" · ")[0] ?? `Day ${s.chapter + 1}`} · ${s.phase.replace("_", " ")}`} />
        <Tile label="Outcome" value={outcomeTitle(game, s.outcome)} />
        <Tile label={w.leaderTitle ?? "Leader"} value={leader?.name ?? (d.run.mode === "crew" ? "crew" : "—")} />
        <Tile label="Active time" value={fmtDuration(s.activeMs)} />
        <Tile label="Actions stored" value={actions} />
        <Tile label="Talk messages" value={`${d.talks.length} (${d.talks.filter((t) => t.source === "ai").length} AI)`} />
        <Tile label="AI cost (est.)" value={d.ai.calls ? `${money(dollars(d.ai))} · ${d.ai.calls} calls` : "—"} />
      </div>
      <p className="text-sm text-white/55">
        Started {when(d.run.startedAt)} · last move {when(d.run.updatedAt)}
        {d.run.finishedAt && ` · finished ${when(d.run.finishedAt)}`} · hints used {s.hintsUsed ?? 0} · seed {d.run.seed}
      </p>

      <Card title="Progress by day">
        <Table head={["Day", "Status", "Time in the day", "Jobs", "Objectives (so far)", "Crisis call", "Vitals at the end"]}>
          {w.chapters.map((ch) => {
            const r = d.days.find((x) => x.day === ch.index);
            const crisis = r?.crisisChoice
              ?.split(",")
              .map((o) => w.crises.flatMap((c) => c.options).find((x) => x.id === o)?.label ?? o)
              .join(", ");
            return (
              <tr key={ch.index}>
                <Td className="whitespace-nowrap">
                  {ch.day.split(" · ")[0]}
                  <div className="text-xs text-white/45">{ch.title}</div>
                </Td>
                <Td>
                  {!r ? (
                    <span className="text-white/35">not reached</span>
                  ) : r.finishedAt ? (
                    <span className="text-[#bfeec4]">finished</span>
                  ) : (
                    <span className="text-[#F2B84B]">in progress</span>
                  )}
                </Td>
                <Td className="whitespace-nowrap text-white/70">
                  {r?.activeMsEnd != null ? fmtDuration(r.activeMsEnd - r.activeMsStart) : r ? fmtDuration(Math.max(0, s.activeMs - r.activeMsStart)) : "—"}
                </Td>
                <Td className="text-white/70">{r?.jobsDone != null ? `${r.jobsDone} done · ${r.jobsSlipped} slipped` : "—"}</Td>
                <Td>{r?.objectivesMet ?? "—"}</Td>
                <Td className="text-white/70">{crisis ?? "—"}</Td>
                <Td className="whitespace-nowrap text-xs text-white/60">
                  {r?.metrics ? (Object.keys(w.metrics) as MetricKey[]).map((m) => `${w.metrics[m].short} ${Math.round(r.metrics![m])}`).join(" · ") : "—"}
                </Td>
              </tr>
            );
          })}
        </Table>
      </Card>

      <div className="grid gap-5 lg:grid-cols-2">
        <Card title="Vitals">
          <div className="space-y-2">
            {(Object.keys(w.metrics) as MetricKey[]).map((m) => (
              <div key={m}>
                <div className="flex justify-between text-sm">
                  <span>{w.metrics[m].label}</span>
                  <span className="tabular-nums">{s.metrics[m]}</span>
                </div>
                <div className="mt-1 h-1.5 rounded-full bg-white/10">
                  <div className="h-full rounded-full bg-[#bfeec4]/70" style={{ width: `${Math.max(0, Math.min(100, s.metrics[m]))}%` }} />
                </div>
              </div>
            ))}
          </div>
        </Card>
        <Card title={w.teamLabel ?? "Team"}>
          <Table head={["Who", "Trust", "Stress", "Mood", "1:1s"]}>
            {w.characters.map((c) => {
              const st = s.chars[c.id];
              return (
                <tr key={c.id}>
                  <Td>
                    {c.name}
                    <div className="text-xs text-white/45">{c.role}</div>
                  </Td>
                  <Td className={cx("tabular-nums", st.relationship < 45 && "text-[#F4A497]")}>{st.relationship}</Td>
                  <Td className={cx("tabular-nums", st.stress > 70 && "text-[#F4A497]")}>{st.stress}</Td>
                  <Td className="text-white/70">{st.mood}</Td>
                  <Td>{st.meetings}</Td>
                </tr>
              );
            })}
          </Table>
        </Card>
      </div>

      <Card title="Leadership seen in play">
        {fp.length ? (
          <Table head={["Capability", "Level", "Score", "Evidence"]}>
            {fp.map((r) => (
              <tr key={r.cap}>
                <Td>{r.label}</Td>
                <Td>{r.level}</Td>
                <Td className="tabular-nums">{Math.round(r.score)}</Td>
                <Td className="text-xs text-white/60">
                  {r.evidence.slice(0, 3).map((e, i) => (
                    <div key={i}>
                      {e.weight > 0 ? "＋" : "－"} {e.note}
                    </div>
                  ))}
                  {r.evidence.length > 3 && <div className="text-white/35">and {r.evidence.length - 3} more</div>}
                </Td>
              </tr>
            ))}
          </Table>
        ) : (
          <p className="text-sm text-white/45">Nothing observed yet.</p>
        )}
        {s.baseline && Object.keys(s.baseline).length > 0 && (
          <p className="mt-3 text-xs text-white/55">
            Self-rating at the start: {Object.entries(s.baseline).map(([c, v]) => `${c} ${v}/5`).join(" · ")}
          </p>
        )}
      </Card>

      <Card title="Day by day">
        <div className="space-y-4">
          {w.chapters.slice(0, s.chapter + 1).map((ch) => {
            const plan = s.plans?.[ch.index];
            const journal = s.journal?.find((j) => j.chapter === ch.index);
            const crises = ch.crises.filter((cid) => s.crisisChoices[cid]);
            const met = ch.objectives.filter((o) => s.objectivesMet.includes(o.id));
            return (
              <div key={ch.index} className="rounded-xl border border-white/10 p-4">
                <div className="font-semibold">
                  {ch.day.split(" · ")[0]}: {ch.title}
                </div>
                {plan && (
                  <div className="mt-2 text-sm">
                    <div className="text-xs uppercase tracking-wide text-white/45">Plan</div>
                    {(plan.results.length ? plan.results : Object.entries(plan.assign).map(([taskId, who]) => ({ taskId, label: taskId, who, fit: "", result: "" }))).map((r) => (
                      <div key={r.taskId} className="flex flex-wrap gap-x-2">
                        <span>{r.label}</span>
                        <span className="text-white/55">→ {ownerName(r.who as string | null)}</span>
                        {r.fit && <span className="text-xs text-white/45">({r.fit} fit)</span>}
                        {r.result && (
                          <span className={cx("text-xs", r.result === "slip" ? "text-[#F4A497]" : r.result === "win" ? "text-[#bfeec4]" : "text-white/55")}>
                            {r.result}
                          </span>
                        )}
                      </div>
                    ))}
                    {plan.worry && <div className="text-xs text-white/50">Worried most about: {ch.plan?.tasks.find((t) => t.id === plan.worry)?.label ?? plan.worry}</div>}
                  </div>
                )}
                {crises.length > 0 && (
                  <div className="mt-2 text-sm">
                    <div className="text-xs uppercase tracking-wide text-white/45">{w.crisisRoomName ?? "Crises"}</div>
                    {crises.map((cid) => {
                      const c = w.crises.find((x) => x.id === cid);
                      const o = c?.options.find((x) => x.id === s.crisisChoices[cid]);
                      return (
                        <div key={cid}>
                          {c?.title ?? cid}: <span className="text-white/70">{o?.label ?? s.crisisChoices[cid]}</span>
                        </div>
                      );
                    })}
                  </div>
                )}
                {ch.objectives.length > 0 && (
                  <div className="mt-2 text-xs text-white/55">
                    Objectives met {met.length}/{ch.objectives.length}
                    {met.length > 0 && `: ${met.map((o) => o.label).join(", ")}`}
                  </div>
                )}
                {journal && !journal.skipped && (
                  <div className="mt-2 rounded-lg bg-white/[0.04] p-3 text-sm">
                    <div className="text-xs uppercase tracking-wide text-white/45">Journal{journal.mood ? ` · ${journal.mood}` : ""}</div>
                    {journal.change && <div>Would change: {journal.change}</div>}
                    {journal.answers?.map((a, i) => (
                      <div key={i}>
                        <span className="text-white/50">{a.q}</span> {a.a}
                      </div>
                    ))}
                    {journal.commitment && <div>Commitment: {journal.commitment}</div>}
                  </div>
                )}
              </div>
            );
          })}
          {s.climaxCalls && s.climaxCalls.length > 0 && (
            <div className="rounded-xl border border-white/10 p-4 text-sm">
              <div className="font-semibold">{w.climax?.title ?? "Final calls"}</div>
              {s.climaxCalls.map((c) => (
                <div key={c.beatId}>
                  {c.title}: <span className="text-white/70">{c.froze ? "froze (no call)" : c.label}</span>
                  <span className="ml-2 text-xs text-white/45">{c.strong ? "the week made this easier" : "the week made this harder"}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </Card>

      <Card
        title={`${w.conversationName ?? "1:1"} talks`}
        right={
          d.talks.length > 0 && (
            <label className="flex items-center gap-2 text-xs text-white/60">
              <input type="checkbox" checked={words} onChange={(e) => setWords(e.target.checked)} />
              Show the player&apos;s words
            </label>
          )
        }
      >
        {meetings.size === 0 ? (
          <p className="text-sm text-white/45">No talks.</p>
        ) : (
          <div className="space-y-4">
            {[...meetings.entries()].map(([key, turns]) => (
              <div key={key} className="rounded-xl border border-white/10 p-4 text-sm">
                <div className="mb-2 font-semibold">
                  {crewName(turns[0].charId)} <span className="text-xs font-normal text-white/45">· talk {turns[0].meeting} · {when(turns[0].at)}</span>
                </div>
                <div className="space-y-3">
                  {turns.map((t) => (
                    <div key={t.id}>
                      <div className="flex flex-wrap gap-1.5">
                        {t.reply.tags.map((tag, i) => (
                          <span
                            key={i}
                            className={cx(
                              "rounded-full px-2 py-0.5 text-xs",
                              GOOD_TAGS.has(tag.category) ? "bg-[#bfeec4]/15 text-[#bfeec4]" : tag.category === "tone" ? "bg-white/10 text-white/60" : "bg-[#E86A5A]/15 text-[#F4A497]",
                            )}
                          >
                            {tag.label}
                          </span>
                        ))}
                        {t.source === "offline" && <span className="text-xs text-white/40">offline reply</span>}
                        {!t.used && <span className="text-xs text-white/40">not counted</span>}
                      </div>
                      {words && <div className="mt-1 text-white/80">You: “{t.message}”</div>}
                      <div className="mt-1 text-white/60">
                        {crewName(t.charId)}: “{t.reply.text}”
                      </div>
                      {t.reply.tip && <div className="mt-1 text-xs text-white/45">Coach: {t.reply.tip}</div>}
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      <Card
        title="Timeline"
        right={
          <Button kind="quiet" onClick={() => setLog(!log)}>
            {log ? "Hide" : `Show all ${s.log.length}`}
          </Button>
        }
      >
        <div className="space-y-2 text-sm">
          {(log ? s.log : s.log.slice(0, 8)).map((e) => (
            <div key={e.id} className="flex gap-3">
              <span className="w-16 shrink-0 text-xs text-white/40">Day {e.chapter + 1}</span>
              <span>
                <span className={cx(e.tone === "good" && "text-[#bfeec4]", e.tone === "bad" && "text-[#F4A497]")}>{e.title}</span>
                <span className="text-white/55"> · {e.detail}</span>
              </span>
            </div>
          ))}
        </div>
      </Card>

      {(s.medallions?.length ?? 0) > 0 && (
        <p className="text-sm text-white/60">Medallions earned this run: {s.medallions!.map(medal).join(", ")}</p>
      )}
    </div>
  );
}

// ── Leaderboard and export ───────────────────────────────────────────────────

type MBoardRow = { userId: string; runId: string; name: string; outcome: string; objectives: number; vitals: number; updatedAt: string };

export function MissionBoard({ game, openRun }: { game: MissionGame; openRun: (id: string) => void }) {
  const { data, error, reload } = useAdmin<MBoardRow[]>(`/missions/${game}/leaderboard?limit=200`);
  if (!data) return <Loading error={error} />;
  return (
    <Card title={`${GAME_NAMES[game]}: leaderboard`} right={<span className="text-xs text-white/45">Outcome first, then objectives, then average vitals</span>}>
      {data.length ? (
        <Table head={["#", "Name", "Outcome", "Objectives", "Health", "Updated", ""]}>
          {data.map((r, i) => (
            <tr key={r.userId}>
              <Td className="text-white/50">{i + 1}</Td>
              <Td>{r.name}</Td>
              <Td>{outcomeTitle(game, r.outcome)}</Td>
              <Td>{r.objectives}</Td>
              <Td>{r.vitals}</Td>
              <Td className="whitespace-nowrap text-white/60">{when(r.updatedAt)}</Td>
              <Td className="whitespace-nowrap">
                <Button kind="quiet" onClick={() => openRun(r.runId)}>
                  Run
                </Button>
                <Button
                  kind="quiet"
                  onClick={async () => {
                    if (!window.confirm(`Take ${r.name} off this leaderboard?`)) return;
                    await adminApi("DELETE", `/missions/${game}/leaderboard/${r.userId}`).catch((e: Error) => window.alert(e.message));
                    reload();
                  }}
                >
                  Remove
                </Button>
              </Td>
            </tr>
          ))}
        </Table>
      ) : (
        <p className="text-sm text-white/45">No finished runs yet.</p>
      )}
    </Card>
  );
}

export function MissionExport({ game }: { game: MissionGame }) {
  const [busy, setBusy] = useState(false);
  return (
    <Card title={`${GAME_NAMES[game]}: export`}>
      <p className="mb-4 text-sm text-white/60">
        Every run as CSV: player, organisation, status, {worldOf(game).leaderOptions?.length ? "commander profile, " : ""}day, outcome, the four vitals, objectives, talks and play time. One run in full (with talks) comes from its
        detail panel as JSON.
      </p>
      <Button
        kind="primary"
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          await adminDownload(`/missions/${game}/export`, `${game}-runs-${new Date().toISOString().slice(0, 10)}.csv`).catch((e: Error) =>
            window.alert(e.message),
          );
          setBusy(false);
        }}
      >
        {busy ? "Preparing…" : "Download runs CSV"}
      </Button>
    </Card>
  );
}

// ── Players ──────────────────────────────────────────────────────────────────

type MPlayerRow = {
  id: string;
  name: string;
  email: string | null;
  org: string | null;
  runs: number;
  finished: number;
  daysDone: number;
  lastPlayed: string | null;
  current: string | null;
  currentDay: number | null;
  best: string | null;
  bestObjectives: number | null;
  bestVitals: number | null;
};

/** The players of one mission game (players are shared by the games; this list is per game). */
export function MissionPlayers({
  game,
  showRuns,
  openRun,
}: {
  game: MissionGame;
  showRuns: (name: string) => void;
  openRun: (id: string) => void;
}) {
  const [q, setQ] = useState("");
  const [search, setSearch] = useState("");
  const [org, setOrg] = useState("");
  const [offset, setOffset] = useState(0);
  const limit = 50;
  const { data, last, error } = useAdmin<{ total: number; rows: MPlayerRow[] }>(
    `/missions/${game}/players?q=${encodeURIComponent(search)}&org=${org}&limit=${limit}&offset=${offset}`,
  );
  const shown = data ?? last;
  return (
    <Card
      title={`${GAME_NAMES[game]}: players`}
      right={
        <form
          className="flex flex-wrap gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            setOffset(0);
            setSearch(q.trim());
          }}
        >
          <OrgPicker
            value={org}
            onChange={(v) => {
              setOffset(0);
              setOrg(v);
            }}
          />
          <input className={inputCls} placeholder="Name or email" value={q} onChange={(e) => setQ(e.target.value)} />
          <Button type="submit">Search</Button>
        </form>
      }
    >
      {!shown ? (
        <Loading error={error} />
      ) : shown.rows.length === 0 ? (
        <p className="text-sm text-white/50">Nobody has played {GAME_NAMES[game]} yet{search || org ? " with these filters" : ""}.</p>
      ) : (
        <>
          <Table head={["Name", "Email", "Organisation", "Runs", "Days finished", "Now", "Best result", "Last played", ""]}>
            {shown.rows.map((p) => (
              <tr key={p.id}>
                <Td>{p.name}</Td>
                <Td className="text-white/70">{p.email ?? <span className="text-white/35">—</span>}</Td>
                <Td className="text-white/70">{p.org ?? <span className="text-white/35">—</span>}</Td>
                <Td>
                  {p.runs}
                  {p.finished > 0 && <span className="ml-1 text-xs text-white/45">({p.finished} finished)</span>}
                </Td>
                <Td>{p.daysDone}</Td>
                <Td className="whitespace-nowrap">
                  {p.current ? (
                    <button className="text-[#bfeec4] hover:underline" onClick={() => openRun(p.current!)}>
                      Day {p.currentDay} →
                    </button>
                  ) : (
                    <span className="text-white/35">—</span>
                  )}
                </Td>
                <Td className="text-white/70">
                  {p.best ? `${outcomeTitle(game, p.best)} · ${p.bestObjectives} obj · health ${p.bestVitals}` : "—"}
                </Td>
                <Td className="whitespace-nowrap text-white/60">{when(p.lastPlayed)}</Td>
                <Td>
                  <Button kind="quiet" onClick={() => showRuns(p.email ?? p.name)}>
                    Runs
                  </Button>
                </Td>
              </tr>
            ))}
          </Table>
          <Pager total={shown.total} offset={offset} limit={limit} onChange={setOffset} />
        </>
      )}
    </Card>
  );
}


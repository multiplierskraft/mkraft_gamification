"use client";

/** Overview, Players, Leaderboard, Answers and Export tabs. */
import { useState } from "react";

import { adminApi, adminDownload, saveJson, useAdmin } from "./api";
import { OrgPicker } from "./orgs";
import { Button, Card, Loading, Pager, Quality, Stat, Table, Td, inputCls, pct, when } from "./ui";

const LEVEL_NAMES = ["Safe Soil", "Signal Roots", "Knot & Rot", "Spore Logic", "Heartwood Accord"];

// ── Overview ─────────────────────────────────────────────────────────────────

type Stats = {
  players: number;
  activeLast7Days: number;
  runs: Record<string, number>;
  endings: { ending: string; runs: number; avgHealth: number }[];
  levels: {
    level: number;
    played: number;
    won: number;
    avgPoints: number | null;
    avgSkill: number | null;
    avgHeartLost: number | null;
    attempts: number;
    abandoned: number;
  }[];
  answers: Record<string, number>;
  recent: { at: string; level: number; won: boolean; points: number; runId: string; player: string }[];
};

export function Overview({ openRun }: { openRun: (id: string) => void }) {
  const { data, error, reload, loading } = useAdmin<Stats>("/stats");
  if (!data) return <Loading error={error} />;
  const answered = Object.values(data.answers).reduce((a, b) => a + b, 0);
  const totalRuns = Object.values(data.runs).reduce((a, b) => a + b, 0);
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
          value={totalRuns}
          hint={`${data.runs.active ?? 0} active · ${data.runs.complete ?? 0} finished · ${data.runs.abandoned ?? 0} abandoned`}
        />
        <Stat label="Answers recorded" value={answered} hint={`${pct(data.answers.good ?? 0, answered)} good · ${pct(data.answers.bad ?? 0, answered)} poor`} />
        <Stat
          label="Endings"
          value={data.endings.reduce((a, e) => a + e.runs, 0)}
          hint={data.endings.map((e) => `${e.ending} ${e.runs}`).join(" · ") || "No finished runs yet"}
        />
      </div>
      <Card title="Levels">
        <Table head={["Level", "Finished", "Won", "Avg skill", "Avg points", "Avg Heartwood lost", "Attempts", "Left part-way"]}>
          {data.levels.map((l) => (
            <tr key={l.level}>
              <Td>
                {l.level}. {LEVEL_NAMES[l.level - 1]}
              </Td>
              <Td>{l.played}</Td>
              <Td>
                {l.won} <span className="text-white/45">({pct(l.won, l.played)})</span>
              </Td>
              <Td>{l.avgSkill ?? "—"}</Td>
              <Td>{l.avgPoints ?? "—"}</Td>
              <Td>{l.avgHeartLost ?? "—"}</Td>
              <Td>{l.attempts}</Td>
              <Td>
                {l.abandoned} <span className="text-white/45">({pct(l.abandoned, l.attempts)})</span>
              </Td>
            </tr>
          ))}
        </Table>
      </Card>
      <Card title="Latest finished levels">
        {data.recent.length ? (
          <Table head={["When", "Player", "Level", "Result", "Points", ""]}>
            {data.recent.map((r, i) => (
              <tr key={i}>
                <Td className="whitespace-nowrap text-white/60">{when(r.at)}</Td>
                <Td>{r.player}</Td>
                <Td>{LEVEL_NAMES[r.level - 1]}</Td>
                <Td>{r.won ? <Quality q="good" /> : <Quality q="bad" />}</Td>
                <Td>{r.points}</Td>
                <Td>
                  <Button kind="quiet" onClick={() => openRun(r.runId)}>
                    Open run
                  </Button>
                </Td>
              </tr>
            ))}
          </Table>
        ) : (
          <p className="text-sm text-white/50">Nobody has finished a level yet.</p>
        )}
      </Card>
    </div>
  );
}

// ── Players ──────────────────────────────────────────────────────────────────

type PlayerRow = {
  id: string;
  name: string;
  email: string | null;
  org: string | null;
  orgCode: string | null;
  createdAt: string;
  runs: number;
  lastRun: string | null;
  levelsDone: number;
  boardHealth: number | null;
  boardScore: number | null;
  onBoard: boolean;
};

export function Players({ showRuns }: { showRuns: (name: string) => void }) {
  const [q, setQ] = useState("");
  const [search, setSearch] = useState("");
  const [org, setOrg] = useState("");
  const [offset, setOffset] = useState(0);
  const limit = 50;
  const { data, last, error, reload } = useAdmin<{ total: number; rows: PlayerRow[] }>(
    `/players?q=${encodeURIComponent(search)}&org=${org}&limit=${limit}&offset=${offset}`,
  );
  const shown = data ?? last;
  const rename = async (p: PlayerRow) => {
    const name = window.prompt(`New name for ${p.name}:`, p.name);
    if (!name || name === p.name) return;
    try {
      await adminApi("PATCH", `/players/${p.id}`, { displayName: name });
      reload();
    } catch (e) {
      window.alert((e as Error).message);
    }
  };
  const unboard = async (p: PlayerRow) => {
    if (!window.confirm(`Take ${p.name} off the leaderboard? They come back if they finish another level.`)) return;
    await adminApi("DELETE", `/leaderboard/${p.id}`).catch((e: Error) => window.alert(e.message));
    reload();
  };
  return (
    <Card
      title="Trust Grove: players"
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
      ) : (
        <>
          <Table head={["Name", "Email", "Organisation", "Joined", "Runs", "Levels finished", "Last run", "Leaderboard", ""]}>
            {shown.rows.map((p) => (
              <tr key={p.id}>
                <Td>{p.name}</Td>
                <Td className="text-white/70">{p.email ?? <span className="text-white/35">—</span>}</Td>
                <Td className="text-white/70">{p.org ?? <span className="text-white/35">—</span>}</Td>
                <Td className="whitespace-nowrap text-white/60">{when(p.createdAt)}</Td>
                <Td>{p.runs}</Td>
                <Td>{p.levelsDone}</Td>
                <Td className="whitespace-nowrap text-white/60">{when(p.lastRun)}</Td>
                <Td>{p.onBoard ? `${p.boardHealth} health · ${p.boardScore} pts` : <span className="text-white/40">—</span>}</Td>
                <Td className="whitespace-nowrap">
                  <Button kind="quiet" onClick={() => showRuns(p.name)} disabled={!p.runs}>
                    Runs
                  </Button>
                  <Button kind="quiet" onClick={() => rename(p)}>
                    Rename
                  </Button>
                  {p.onBoard && (
                    <Button kind="quiet" onClick={() => unboard(p)}>
                      Off board
                    </Button>
                  )}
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

// ── Leaderboard ──────────────────────────────────────────────────────────────

type BoardRow = {
  userId: string;
  runId: string;
  name: string;
  score: number;
  health: number;
  levels: number;
  ending: string | null;
  updatedAt: string;
};

export function Leaderboard({ openRun }: { openRun: (id: string) => void }) {
  const { data, error, reload } = useAdmin<BoardRow[]>("/leaderboard?limit=200");
  if (!data) return <Loading error={error} />;
  const remove = async (r: BoardRow) => {
    if (!window.confirm(`Take ${r.name} off the leaderboard?`)) return;
    await adminApi("DELETE", `/leaderboard/${r.userId}`).catch((e: Error) => window.alert(e.message));
    reload();
  };
  const rename = async (r: BoardRow) => {
    const name = window.prompt(`New name for ${r.name}:`, r.name);
    if (!name || name === r.name) return;
    await adminApi("PATCH", `/players/${r.userId}`, { displayName: name }).catch((e: Error) => window.alert(e.message));
    reload();
  };
  return (
    <Card
      title="Leaderboard"
      right={
        <span className="text-xs text-white/45">Healthiest tree first, then levels finished, then points</span>
      }
    >
      {data.length ? (
        <Table head={["#", "Name", "Health", "Levels", "Points", "Ending", "Updated", ""]}>
          {data.map((r, i) => (
            <tr key={r.userId}>
              <Td className="text-white/50">{i + 1}</Td>
              <Td>{r.name}</Td>
              <Td>{r.health}</Td>
              <Td>{r.levels}/5</Td>
              <Td>{r.score}</Td>
              <Td>{r.ending ?? "—"}</Td>
              <Td className="whitespace-nowrap text-white/60">{when(r.updatedAt)}</Td>
              <Td className="whitespace-nowrap">
                <Button kind="quiet" onClick={() => openRun(r.runId)}>
                  Run
                </Button>
                <Button kind="quiet" onClick={() => rename(r)}>
                  Rename
                </Button>
                <Button kind="quiet" onClick={() => remove(r)}>
                  Remove
                </Button>
              </Td>
            </tr>
          ))}
        </Table>
      ) : (
        <p className="text-sm text-white/50">The board is empty.</p>
      )}
    </Card>
  );
}

// ── Answers ──────────────────────────────────────────────────────────────────

type AnswerPrompt = {
  level: number;
  promptId: string;
  total: number;
  options: { chosenId: string; chosenText: string; quality: string; style: string | null; n: number; avgMs: number | null }[];
};

export function Answers() {
  const [level, setLevel] = useState(0);
  const { data, last, error } = useAdmin<AnswerPrompt[]>(`/answers${level ? `?level=${level}` : ""}`);
  const shown = data ?? last;
  return (
    <Card
      title="How players answer"
      right={
        <div className="flex flex-wrap gap-1">
          {[0, 1, 2, 3, 4, 5].map((l) => (
            <Button key={l} kind={l === level ? "primary" : "quiet"} onClick={() => setLevel(l)}>
              {l ? `Level ${l}` : "All"}
            </Button>
          ))}
        </div>
      }
    >
      {!shown ? (
        <Loading error={error} />
      ) : !shown.length ? (
        <p className="text-sm text-white/50">No answers recorded yet.</p>
      ) : (
        <div className="space-y-6">
          {shown.map((p) => (
            <div key={p.promptId}>
              <div className="mb-2 flex items-baseline justify-between">
                <h3 className="font-mono text-sm text-white/80">{p.promptId}</h3>
                <span className="text-xs text-white/45">{p.total} answers</span>
              </div>
              <div className="space-y-1.5">
                {p.options.map((o) => (
                  <div key={o.chosenId} className="grid grid-cols-[1fr_auto] items-center gap-3 text-sm">
                    <div className="relative overflow-hidden rounded-lg bg-white/[0.04] px-3 py-1.5">
                      <div
                        className={
                          "absolute inset-y-0 left-0 " +
                          (o.quality === "good" ? "bg-[#bfeec4]/20" : o.quality === "bad" ? "bg-[#E86A5A]/20" : o.quality === "ok" ? "bg-[#F2B84B]/20" : "bg-white/10")
                        }
                        style={{ width: `${(o.n / p.total) * 100}%` }}
                      />
                      <span className="relative">{o.chosenText}</span>
                    </div>
                    <div className="flex items-center gap-2 whitespace-nowrap text-xs text-white/60">
                      <Quality q={o.quality} />
                      <span className="w-10 text-right tabular-nums">{pct(o.n, p.total)}</span>
                      <span className="w-16 text-right tabular-nums">{o.avgMs !== null ? `${(o.avgMs / 1000).toFixed(1)} s` : ""}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
          <p className="text-xs text-white/40">Time is from the player&apos;s previous action to the answer.</p>
        </div>
      )}
    </Card>
  );
}

// ── Export ───────────────────────────────────────────────────────────────────

export function Exports() {
  const [busy, setBusy] = useState<string | null>(null);
  const run = (name: string, fn: () => Promise<void>) => async () => {
    setBusy(name);
    try {
      await fn();
    } catch (e) {
      window.alert((e as Error).message);
    } finally {
      setBusy(null);
    }
  };
  const day = new Date().toISOString().slice(0, 10);
  return (
    <div className="grid gap-4 md:grid-cols-2">
      <Card title="Every answer (CSV)">
        <p className="mb-4 text-sm text-white/60">
          One row per question answered: player, run, level, the question, the answer, its rating and style,
          the time taken and its effects. Opens in Excel or Google Sheets. Newest first, up to 50,000 rows.
        </p>
        <Button kind="primary" disabled={!!busy} onClick={run("csv", () => adminDownload("/export/decisions", `grove-decisions-${day}.csv`))}>
          {busy === "csv" ? "Preparing…" : "Download CSV"}
        </Button>
      </Card>
      <Card title="Game words (JSON)">
        <p className="mb-4 text-sm text-white/60">
          Every word the game shows, by key, as published now. Edit it and load it back on the Content tab, or keep it as a backup.
        </p>
        <Button
          kind="primary"
          disabled={!!busy}
          onClick={run("json", async () => {
            const c = await adminApi<{ version: number; texts: Record<string, string> }>("GET", "/content");
            saveJson(c.texts, `grove-content-v${c.version}-${day}.json`);
          })}
        >
          {busy === "json" ? "Preparing…" : "Download JSON"}
        </Button>
      </Card>
      <Card title="One run, for the AI report">
        <p className="text-sm text-white/60">
          Open a run on the Runs tab and use <b>Download JSON</b>: it&apos;s the same report data the AI summary reads.
        </p>
      </Card>
    </div>
  );
}

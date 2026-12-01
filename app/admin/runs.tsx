"use client";

/** The Runs tab, and one run in full: every question and answer, reflections, attempts. */
import { useState } from "react";

import { downloadReport } from "@/components/mycelia/report";
import { loadContent } from "@/components/mycelia/sync";
import type { Run } from "@/engine/grove/run";
import { Markdown } from "@/lib/markdown";

import { adminApi, saveJson, useAdmin } from "./api";
import { OrgPicker } from "./orgs";
import { Button, Card, Loading, Pager, Quality, Table, Td, cx, inputCls, when } from "./ui";

type RunRow = {
  id: string;
  player: string;
  org: string | null;
  status: "active" | "complete" | "abandoned";
  level: number;
  health: number;
  energy: number;
  ending: string | null;
  relaxed: boolean;
  contentVersion: number | null;
  startedAt: string;
  endedAt: string | null;
  decisions: number;
};

export function Runs({
  search: initial,
  org: initialOrg = "",
  openRun,
}: {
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
  const { data, last, error } = useAdmin<{ total: number; rows: RunRow[] }>(
    `/runs?status=${status}&org=${org}&q=${encodeURIComponent(search)}&limit=${limit}&offset=${offset}`,
  );
  const shown = data ?? last;
  return (
    <Card
      title="Runs"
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
          <input className={inputCls} placeholder="Player name or run id" value={q} onChange={(e) => setQ(e.target.value)} />
          <Button type="submit">Search</Button>
        </form>
      }
    >
      {!shown ? (
        <Loading error={error} />
      ) : (
        <>
          <Table head={["Started", "Player", "Organisation", "Status", "Level", "Health", "Ending", "Answers", "Words", ""]}>
            {shown.rows.map((r) => (
              <tr key={r.id} className="cursor-pointer hover:bg-white/[0.03]" onClick={() => openRun(r.id)}>
                <Td className="whitespace-nowrap text-white/60">{when(r.startedAt)}</Td>
                <Td>
                  {r.player}
                  {r.relaxed && <span className="ml-2 text-xs text-white/45">relaxed</span>}
                </Td>
                <Td className="text-white/70">{r.org ?? <span className="text-white/35">—</span>}</Td>
                <Td>{r.status === "complete" ? "finished" : r.status}</Td>
                <Td>{r.level > 5 ? "done" : `${r.level}/5`}</Td>
                <Td>{r.health}</Td>
                <Td>{r.ending ?? "—"}</Td>
                <Td>{r.decisions}</Td>
                <Td className="text-white/50">{r.contentVersion ? `v${r.contentVersion}` : "code"}</Td>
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

type Decision = {
  seq: number;
  at: string;
  msSincePrevious: number | null;
  promptId: string;
  prompt: string;
  optionsShown: { id: string; text: string; quality?: string; available?: boolean }[];
  chosen: { id: string; text: string; quality: string; style: string | null };
  effects: Record<string, unknown>;
  coaching: string | null;
};

type Report = {
  player: { name: string };
  run: {
    id: string;
    status: string;
    relaxed: boolean;
    contentVersion: number | null;
    startedAt: string;
    endedAt: string | null;
    levelsFinished: number;
    ending: string | null;
    endingTitle: string | null;
    health: number;
    points: number;
    energyLeft: number;
    sprintBonus: number;
    hiddenFinds: string[];
  };
  levels: {
    level: number;
    name: string;
    skill: string;
    played: boolean;
    attempts: number;
    won: boolean | null;
    skillScore: number | null;
    points: number | null;
    summary: string | null;
    badge: string | null;
    heartwood: { gain: number; lost: number; disasters: number } | null;
    durationMs: number | null;
    decisions: Decision[];
    reflection: { question: string; text: string } | null;
  }[];
  totals: {
    decisions: number;
    quality: Record<string, number>;
    styleMix: Record<string, number>;
    badges: string[];
    finalTrust: Record<string, number>;
  };
};

type Detail = {
  report: Report;
  run: Run;
  attempts: { id: string; level: number; status: string; startedAt: string; endedAt: string | null; issues: string[] | null }[];
  aiReport: { model: string; summary: string; createdAt: string } | null;
};

const effectText = (e: Record<string, unknown>) =>
  Object.entries(e)
    .map(([k, v]) =>
      typeof v === "object" && v
        ? `${k} ${Object.entries(v as Record<string, number>)
            .map(([a, b]) => `${a} ${b > 0 ? "+" : ""}${b}`)
            .join(", ")}`
        : `${k} ${typeof v === "number" && v > 0 ? "+" : ""}${v}`,
    )
    .join(" · ");

export function RunDetail({ id, onClose }: { id: string; onClose: () => void }) {
  const { data, error, reload } = useAdmin<Detail>(`/runs/${id}`);
  const [open, setOpen] = useState<number | null>(null);
  const [writing, setWriting] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [pdf, setPdf] = useState(false);
  const savePdf = async () => {
    if (!data) return;
    setPdf(true);
    try {
      // The run's own words (level names, lessons), as the player saw them.
      await loadContent(data.run.contentVersion);
      await downloadReport(data.run, data.report.player.name ?? "Player", data.aiReport?.summary ?? null);
    } catch (e) {
      window.alert(`Couldn't make the PDF: ${(e as Error).message}`);
    } finally {
      setPdf(false);
    }
  };
  const writeSummary = async (fresh: boolean) => {
    setWriting(true);
    setAiError(null);
    try {
      await adminApi("POST", `/runs/${id}/summary`, { fresh });
      reload();
    } catch (e) {
      setAiError((e as Error).message);
    } finally {
      setWriting(false);
    }
  };
  const played = data?.report.levels.some((l) => l.played) ?? false;
  return (
    <div className="fixed inset-0 z-40 flex justify-end bg-black/60" onClick={onClose}>
      <div
        className="h-full w-full max-w-4xl overflow-y-auto border-l border-white/10 bg-[#0f1a1c] p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-5 flex items-start justify-between gap-4">
          <div>
            <div className="text-xs uppercase tracking-wide text-white/45">Run</div>
            <h2 className="text-xl font-semibold">{data?.report.player.name ?? "…"}</h2>
            <div className="font-mono text-xs text-white/40">{id}</div>
          </div>
          <div className="flex flex-wrap justify-end gap-2">
            {data && data.report.levels.some((l) => l.played) && (
              <Button kind="primary" disabled={pdf} onClick={() => void savePdf()}>
                {pdf ? "Making PDF…" : "Download PDF report"}
              </Button>
            )}
            {data && (
              <Button onClick={() => saveJson(data.report, `grove-run-${id.slice(0, 8)}.json`)}>Download JSON</Button>
            )}
            {data && (
              <Button onClick={() => void navigator.clipboard.writeText(JSON.stringify(data.report, null, 2))}>
                Copy JSON
              </Button>
            )}
            {data?.report.run.status === "active" && (
              <Button
                onClick={async () => {
                  const n = data.report.run.levelsFinished + 1;
                  if (
                    !window.confirm(
                      `Reset Level ${n} for ${data.report.player.name ?? "this player"}?\n\nThe level they're playing now starts again from the beginning: its objectives, conversations and clock. Their ${data.report.run.levelsFinished} finished level${data.report.run.levelsFinished === 1 ? "" : "s"} are kept.`,
                    )
                  )
                    return;
                  try {
                    const r = await adminApi<{ level: number }>("POST", `/runs/${id}/reset-level`);
                    window.alert(`Level ${r.level} will restart on the player's screen within a few seconds.`);
                  } catch (e) {
                    window.alert((e as Error).message);
                  }
                  reload();
                }}
              >
                Reset current level
              </Button>
            )}
            {data?.report.run.status === "active" && (
              <Button
                kind="danger"
                onClick={async () => {
                  if (
                    !window.confirm(
                      "Reset the entire game for this player?\n\nThis run is closed with all its levels. The player starts a new game from the beginning. This can't be undone.",
                    )
                  )
                    return;
                  await adminApi("POST", `/runs/${id}/abandon`).catch((e: Error) => window.alert(e.message));
                  reload();
                }}
              >
                Reset entire game
              </Button>
            )}
            <Button kind="quiet" onClick={onClose}>
              ✕
            </Button>
          </div>
        </div>
        {!data ? (
          <Loading error={error} />
        ) : (
          <div className="space-y-5">
            <div className="grid grid-cols-2 gap-3 text-sm md:grid-cols-4">
              {[
                ["Status", data.report.run.status === "complete" ? "finished" : data.report.run.status],
                ["Ending", data.report.run.endingTitle ?? "—"],
                ["Health", data.report.run.health],
                ["Points", data.report.run.points],
                ["Levels finished", `${data.report.run.levelsFinished}/5`],
                ["Energy left", data.report.run.energyLeft],
                ["Answers", data.report.totals.decisions],
                ["Words", data.report.run.contentVersion ? `version ${data.report.run.contentVersion}` : "code"],
              ].map(([k, v]) => (
                <div key={k as string} className="rounded-xl bg-white/[0.04] p-3">
                  <div className="text-xs text-white/45">{k}</div>
                  <div className="font-semibold">{v}</div>
                </div>
              ))}
            </div>
            <div className="text-sm text-white/60">
              Started {when(data.report.run.startedAt)}
              {data.report.run.endedAt && ` · ended ${when(data.report.run.endedAt)}`}
              {data.report.run.relaxed && " · relaxed mode"} · style{" "}
              {Object.entries(data.report.totals.styleMix)
                .map(([k, v]) => `${k} ${Math.round(v * 100)}%`)
                .join(", ")}
              {data.report.totals.badges.length > 0 && ` · badges: ${data.report.totals.badges.join(", ")}`}
            </div>

            <Card
              title={data.aiReport ? `AI summary (${data.aiReport.model}, ${when(data.aiReport.createdAt)})` : "AI summary"}
              right={
                played && (
                  <Button kind={data.aiReport ? "quiet" : "primary"} disabled={writing} onClick={() => writeSummary(!!data.aiReport)}>
                    {writing ? "Writing… (about a minute)" : data.aiReport ? "Write a new one" : "Write summary"}
                  </Button>
                )
              }
            >
              {aiError && <p className="mb-2 text-sm text-[#F4A497]">{aiError}</p>}
              {data.aiReport ? (
                <div className="text-sm leading-relaxed text-white/80">
                  <Markdown
                    text={data.aiReport.summary}
                    classes={{
                      h: "mt-3 mb-1 font-semibold text-[#F2B84B]",
                      p: "mb-2",
                      ul: "mb-2 list-disc space-y-1 pl-5",
                      ol: "mb-2 list-decimal space-y-1 pl-5",
                    }}
                  />
                </div>
              ) : (
                <p className="text-sm text-white/50">
                  {played
                    ? "No summary yet. Players get one automatically when they finish all five levels."
                    : "Nothing to summarise until a level is finished."}
                </p>
              )}
            </Card>

            <Card title="Journal (Spore Log)">
              {data.report.levels.some((l) => l.reflection) ? (
                <ul className="space-y-2">
                  {data.report.levels
                    .filter((l) => l.reflection)
                    .map((l) => (
                      <li key={l.level} className="rounded-xl bg-white/[0.03] p-3 text-sm">
                        <div className="text-xs text-white/45">
                          Level {l.level} · {l.reflection!.question}
                        </div>
                        <p className="mt-1 whitespace-pre-wrap italic text-white/85">{l.reflection!.text}</p>
                      </li>
                    ))}
                </ul>
              ) : (
                <p className="text-sm text-white/50">No journal entries yet.</p>
              )}
            </Card>

            {data.report.levels.map((l) => (
              <div key={l.level} className="rounded-2xl border border-white/10">
                <button
                  type="button"
                  className="flex w-full items-center justify-between gap-3 p-4 text-left hover:bg-white/[0.03]"
                  onClick={() => setOpen(open === l.level ? null : l.level)}
                >
                  <div>
                    <div className="font-semibold">
                      {l.level}. {l.name} <span className="text-sm font-normal text-white/45">· {l.skill}</span>
                    </div>
                    <div className="text-sm text-white/55">
                      {l.played
                        ? `${l.won ? "Won" : "Not won"} · skill ${l.skillScore} · ${l.points} pts · Heartwood +${l.heartwood?.gain ?? 0} −${l.heartwood?.lost ?? 0}${l.badge ? ` · badge: ${l.badge}` : ""}${l.durationMs ? ` · ${Math.round(l.durationMs / 1000)} s` : ""}`
                        : l.attempts
                          ? `Started ${l.attempts}×, not finished`
                          : "Not played"}
                    </div>
                  </div>
                  <span className="text-sm text-white/45">
                    {l.decisions.length} answers {open === l.level ? "▲" : "▼"}
                  </span>
                </button>
                {open === l.level && (
                  <div className="space-y-3 border-t border-white/10 p-4">
                    {l.summary && <p className="text-sm text-white/70">{l.summary}</p>}
                    {l.decisions.map((d) => (
                      <div key={d.seq} className="rounded-xl bg-white/[0.03] p-3 text-sm">
                        <div className="mb-1 flex flex-wrap items-center justify-between gap-2 text-xs text-white/45">
                          <span className="font-mono">{d.promptId}</span>
                          <span>
                            {d.msSincePrevious !== null && `${(d.msSincePrevious / 1000).toFixed(1)} s · `}
                            {when(d.at)}
                          </span>
                        </div>
                        <p className="text-white/80">{d.prompt}</p>
                        <ul className="mt-2 space-y-1">
                          {d.optionsShown.map((o) => (
                            <li
                              key={o.id}
                              className={cx(
                                "flex items-start gap-2 rounded-lg px-2 py-1",
                                o.id === d.chosen.id ? "bg-white/10" : "text-white/45",
                                o.available === false && "line-through",
                              )}
                            >
                              <span>{o.id === d.chosen.id ? "●" : "○"}</span>
                              <span className="flex-1">{o.text}</span>
                              {o.id === d.chosen.id && <Quality q={d.chosen.quality} />}
                            </li>
                          ))}
                        </ul>
                        {(d.coaching || Object.keys(d.effects).length > 0) && (
                          <p className="mt-2 text-xs text-white/50">
                            {d.chosen.style && `${d.chosen.style} · `}
                            {effectText(d.effects)}
                            {d.coaching && ` — ${d.coaching}`}
                          </p>
                        )}
                      </div>
                    ))}
                    {l.reflection && (
                      <div className="rounded-xl border border-[#bfeec4]/20 p-3 text-sm">
                        <div className="text-xs text-white/45">Spore Log · {l.reflection.question}</div>
                        <p className="mt-1 whitespace-pre-wrap italic text-white/80">{l.reflection.text}</p>
                      </div>
                    )}
                  </div>
                )}
              </div>
            ))}

            <Card title="Level attempts">
              <Table head={["Level", "Status", "Started", "Ended", "Server notes"]}>
                {data.attempts.map((a) => (
                  <tr key={a.id}>
                    <Td>{a.level}</Td>
                    <Td>{a.status.replace("_", " ")}</Td>
                    <Td className="whitespace-nowrap text-white/60">{when(a.startedAt)}</Td>
                    <Td className="whitespace-nowrap text-white/60">{when(a.endedAt)}</Td>
                    <Td className="text-xs text-white/50">{a.issues?.length ? a.issues.join("; ") : "—"}</Td>
                  </tr>
                ))}
              </Table>
            </Card>
          </div>
        )}
      </div>
    </div>
  );
}

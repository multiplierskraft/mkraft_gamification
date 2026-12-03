"use client";

/**
 * The Live tab, for running a session: pause play for everyone, one organisation or one player,
 * and give a player extra time on the level they're playing. Refreshes every few seconds.
 * Players see the pause within about five seconds; their level clock stops until you resume.
 */
import { useEffect, useState } from "react";

import { adminApi, useAdmin } from "./api";
import { OrgPicker } from "./orgs";
import { Button, Card, Loading, Table, Td, cx, when } from "./ui";

type Pause = {
  id: number;
  scope: "all" | "org" | "user";
  orgId: number | null;
  userId: string | null;
  startedAt: string;
  org: string | null;
  player: string | null;
};

type Playing = {
  attemptId: string;
  level: number;
  startedAt: string;
  extraMs: number;
  userId: string;
  player: string;
  orgId: number | null;
  org: string | null;
  lastEventAt: string | null;
  paused: boolean;
  pausedSelf: boolean;
  /** Mission games: where in the day the player is. */
  phase?: string;
};

const TIMED = new Set([1, 3, 5]);

const ago = (iso: string | null) => {
  if (!iso) return "—";
  const s = Math.round((Date.now() - new Date(iso).getTime()) / 1000);
  return s < 60 ? `${s}s ago` : s < 3600 ? `${Math.round(s / 60)} min ago` : when(iso);
};

/** `game`: the game this tab controls. Each game is paused on its own; missions have no clock. */
export function Live({ game = "grove" }: { game?: "grove" | "summit" | "orbit" }) {
  const mission = game !== "grove";
  const live = useAdmin<{ pauses: Pause[]; playing: Playing[] }>(`/live?game=${game}`);
  const { error, reload } = live;
  // While it refreshes, keep showing the last answer.
  const data = live.data ?? live.last;
  const [org, setOrg] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  useEffect(() => {
    const id = setInterval(reload, 5000);
    return () => clearInterval(id);
  }, [reload]);

  const act = async (path: string, body: unknown, done: string) => {
    setBusy(true);
    setMsg(null);
    try {
      await adminApi("POST", path, { ...(body as object), game });
      setMsg({ ok: true, text: done });
      reload();
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message });
    } finally {
      setBusy(false);
    }
  };

  if (!data) return <Loading error={error} />;
  const everyone = data.pauses.find((p) => p.scope === "all");
  const orgId = org === "" || org === "0" ? null : Number(org);
  const orgPaused = orgId !== null && data.pauses.some((p) => p.scope === "org" && p.orgId === orgId);

  return (
    <div className="space-y-5">
      <Card
        title="Pause play"
        right={
          <span className="text-xs text-white/45">
            Players see it within about 5 seconds.{" "}
            {mission ? "The game stops until you resume." : "Level clocks stop while paused."}
          </span>
        }
      >
        <div className="grid gap-4 md:grid-cols-2">
          <div className="rounded-xl border border-white/10 p-4">
            <div className="text-sm font-semibold">Everyone</div>
            <p className="mt-1 text-xs text-white/55">
              {everyone ? `Paused since ${when(everyone.startedAt)}.` : "Playing."}
            </p>
            <div className="mt-3">
              {everyone ? (
                <Button kind="primary" disabled={busy} onClick={() => act("/live/resume", { scope: "all" }, "Resumed for everyone.")}>
                  Resume everyone
                </Button>
              ) : (
                <Button kind="danger" disabled={busy} onClick={() => act("/live/pause", { scope: "all" }, "Paused for everyone.")}>
                  Pause everyone
                </Button>
              )}
            </div>
          </div>
          <div className="rounded-xl border border-white/10 p-4">
            <div className="text-sm font-semibold">One organisation</div>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <OrgPicker value={org} onChange={setOrg} />
              {orgId !== null &&
                (orgPaused ? (
                  <Button kind="primary" disabled={busy} onClick={() => act("/live/resume", { scope: "org", orgId }, "Resumed for that organisation.")}>
                    Resume
                  </Button>
                ) : (
                  <Button kind="danger" disabled={busy} onClick={() => act("/live/pause", { scope: "org", orgId }, "Paused for that organisation.")}>
                    Pause
                  </Button>
                ))}
            </div>
          </div>
        </div>
        {msg && <p className={cx("mt-3 text-sm", msg.ok ? "text-[#bfeec4]" : "text-[#F4A497]")}>{msg.text}</p>}
        {data.pauses.length > 0 && (
          <div className="mt-4">
            <div className="mb-1 text-xs uppercase tracking-wide text-white/45">Pauses on now</div>
            <ul className="space-y-1 text-sm">
              {data.pauses.map((p) => (
                <li key={p.id} className="flex items-center justify-between gap-2 rounded-lg bg-white/[0.04] px-3 py-2">
                  <span>
                    {p.scope === "all" ? "Everyone" : p.scope === "org" ? `Organisation: ${p.org}` : `Player: ${p.player}`}
                    <span className="ml-2 text-white/45">since {when(p.startedAt)}</span>
                  </span>
                  <Button
                    kind="quiet"
                    disabled={busy}
                    onClick={() => act("/live/resume", { scope: p.scope, orgId: p.orgId ?? undefined, userId: p.userId ?? undefined }, "Resumed.")}
                  >
                    Resume
                  </Button>
                </li>
              ))}
            </ul>
          </div>
        )}
      </Card>

      <Card
        title={mission ? "Playing now" : "Playing a level now"}
        right={
          <span className="text-xs text-white/45">
            {mission ? "Runs in progress that moved in the last 3 hours" : "Levels started in the last 3 hours and not finished"}
          </span>
        }
      >
        {data.playing.length === 0 ? (
          <p className="text-sm text-white/50">{mission ? "Nobody is playing right now." : "Nobody is in a level right now."}</p>
        ) : (
          <Table
            head={
              mission
                ? ["Player", "Organisation", "Day", "Started", "Last action", "Status", ""]
                : ["Player", "Organisation", "Level", "Started", "Last action", "Status", "Extra time", ""]
            }
          >
            {data.playing.map((p) => (
              <tr key={p.attemptId}>
                <Td>{p.player}</Td>
                <Td className="text-white/70">{p.org ?? <span className="text-white/35">—</span>}</Td>
                <Td>{mission ? `Day ${p.level} · ${p.phase?.replace("_", " ")}` : p.level}</Td>
                <Td className="whitespace-nowrap text-white/60">{ago(p.startedAt)}</Td>
                <Td className="whitespace-nowrap text-white/60">{ago(p.lastEventAt)}</Td>
                <Td>{p.paused ? <span className="text-[#F2B84B]">paused</span> : "playing"}</Td>
                {!mission && <Td>{p.extraMs ? `+${Math.round(p.extraMs / 1000)} s` : "—"}</Td>}
                <Td className="whitespace-nowrap">
                  {p.pausedSelf ? (
                    <Button kind="quiet" disabled={busy} onClick={() => act("/live/resume", { scope: "user", userId: p.userId }, `Resumed ${p.player}.`)}>
                      Resume
                    </Button>
                  ) : (
                    <Button kind="quiet" disabled={busy} onClick={() => act("/live/pause", { scope: "user", userId: p.userId }, `Paused ${p.player}.`)}>
                      Pause
                    </Button>
                  )}
                  {mission ? null : TIMED.has(p.level) ? (
                    [60, 120, 300].map((s) => (
                      <Button
                        key={s}
                        kind="quiet"
                        disabled={busy}
                        onClick={() => act("/live/extra-time", { attemptId: p.attemptId, seconds: s }, `Gave ${p.player} ${s / 60} more minute${s === 60 ? "" : "s"}.`)}
                      >
                        +{s / 60} min
                      </Button>
                    ))
                  ) : (
                    <span className="ml-2 text-xs text-white/40">no clock in this level</span>
                  )}
                </Td>
              </tr>
            ))}
          </Table>
        )}
      </Card>
    </div>
  );
}

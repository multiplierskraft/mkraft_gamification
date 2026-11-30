/**
 * The leaderboard: one line per player, their best run, healthiest tree first. A player's line
 * is sent after every level, so the board moves while people play. The shared board lives on
 * the server (/api/leaderboard); a copy is kept in this browser and shown on its own when the
 * server has no database set up or can't be reached.
 */
import { useEffect, useState } from "react";

import { loadPlayer, type Player } from "@/lib/game/player";

import type { Ending, Run } from "./run";
import { groveScore, healthOf } from "./run";

export type Entry = {
  playerId: string;
  runId: string;
  name: string;
  score: number;
  health: number;
  /** Levels finished in this run, 0–5. */
  levels: number;
  /** Set once the run is over. */
  ending: Ending | null;
  at: number;
};

export type Standings = {
  /** Every player (the server), or only those who played in this browser. */
  shared: boolean;
  top: Entry[];
  /** Where this player stands (1 = first), if they're on the board. */
  you: { rank: number; entry: Entry } | null;
};

const KEY = "treeoflife.board.v2";
/** Sent after a player's line changes, so every board on the page refreshes. */
const CHANGED = "treeoflife:board";

/** The run's total score: every point earned across the five levels, plus Growth bonuses. */
export const totalScore = (run: Run) => groveScore(run).base;

/** Healthiest tree first; then more levels done; then points. Same rule as the server. */
const rankOf = (e: Entry) => e.health * 100_000 + e.levels * 10_000 + e.score;

const entryOf = (run: Run, p: Player): Entry => ({
  playerId: p.id,
  runId: run.id,
  name: p.name,
  score: totalScore(run),
  health: healthOf(run),
  levels: run.results.length,
  ending: run.ending ?? null,
  at: Date.now(),
});

function loadLocal(): Entry[] {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as Entry[]) : [];
  } catch {
    return [];
  }
}

/** The run in play updates its own line; a new run only replaces a better one. */
function keep(board: Entry[], e: Entry) {
  const prev = board.find((x) => x.playerId === e.playerId);
  if (prev && prev.runId !== e.runId && rankOf(e) < rankOf(prev)) return board;
  return [...board.filter((x) => x.playerId !== e.playerId), e].sort(
    (a, b) => rankOf(b) - rankOf(a),
  );
}

function localStandings(playerId: string | undefined, limit: number): Standings {
  const board = loadLocal();
  const i = board.findIndex((e) => e.playerId === playerId);
  return {
    shared: false,
    top: board.slice(0, limit),
    you: i >= 0 ? { rank: i + 1, entry: board[i] } : null,
  };
}

async function sharedStandings(res: Response): Promise<Standings | null> {
  if (!res.ok) return null;
  const body = (await res.json()) as Omit<Standings, "shared"> & { configured?: boolean };
  return body.configured ? { shared: true, top: body.top, you: body.you } : null;
}

/** Sends this player's standing after a level. Quietly does nothing without a name. */
export async function postStanding(run: Run) {
  const p = loadPlayer();
  if (!p) return;
  const e = entryOf(run, p);
  try {
    localStorage.setItem(KEY, JSON.stringify(keep(loadLocal(), e).slice(0, 50)));
  } catch {
    /* storage unavailable */
  }
  try {
    await fetch("/api/leaderboard", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(e),
    });
  } catch {
    /* offline: the device's board still has it */
  }
  window.dispatchEvent(new Event(CHANGED));
}

/** Tells every board on the page to reload (after the server moved this player's line). */
export const refreshBoards = () => window.dispatchEvent(new Event(CHANGED));

export async function fetchStandings(limit = 10): Promise<Standings> {
  const p = loadPlayer();
  try {
    const q = new URLSearchParams({ limit: String(limit), ...(p ? { playerId: p.id } : {}) });
    const shared = await sharedStandings(await fetch(`/api/leaderboard?${q}`));
    if (shared) return shared;
  } catch {
    /* unreachable: fall back to this device */
  }
  return localStandings(p?.id, limit);
}

/** The board, kept fresh: on mount, after any standing is sent, and every half minute. */
export function useStandings(limit = 10) {
  const [s, setS] = useState<Standings | null>(null);
  useEffect(() => {
    let live = true;
    const load = () => fetchStandings(limit).then((x) => live && setS(x));
    load();
    const id = setInterval(load, 30_000);
    window.addEventListener(CHANGED, load);
    return () => {
      live = false;
      clearInterval(id);
      window.removeEventListener(CHANGED, load);
    };
  }, [limit]);
  return s;
}

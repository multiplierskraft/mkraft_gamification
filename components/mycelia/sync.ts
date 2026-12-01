/**
 * The Grove's link to the server. When the server has a database, the run lives there: this
 * module creates and loads runs, records every action the player takes in a level (in order,
 * with the browser's time), and asks the server to complete the level. The server replays the
 * actions through the same rules and sends back the run, which the game then shows.
 *
 * Without a database (or offline) the game plays as before, in the browser alone. A run made
 * in the browser (id "run_…") stays a browser run; a server run has a UUID.
 */
import { useCallback, useReducer } from "react";

import { applyContent } from "@/engine/grove/text";
import { deviceId } from "@/lib/game/player";

import type { LevelOutcome, Run } from "./run";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Is this run kept on the server? */
export const onServer = (run: Run | null | undefined) => !!run && UUID.test(run.id);

type Reply<T> = { status: number; data: T | null };

async function api<T>(method: string, path: string, body?: unknown, keepalive = false): Promise<Reply<T>> {
  const res = await fetch(path, {
    method,
    credentials: "same-origin",
    keepalive,
    headers: body === undefined ? undefined : { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  let data: T | null = null;
  try {
    data = text ? (JSON.parse(text) as T) : null;
  } catch {
    /* not JSON */
  }
  return { status: res.status, data };
}

const fail = (r: Reply<unknown>) =>
  new Error((r.data as { error?: string } | null)?.error ?? `Server answered ${r.status}`);

async function must<T>(p: Promise<Reply<T>>): Promise<T> {
  const r = await p;
  if (r.status >= 300 || r.data === null) throw fail(r);
  return r.data;
}

/** The server's run for this player, or `configured: false` when there's no server to use. */
export async function loadServerRun(): Promise<{ configured: false } | { configured: true; run: Run | null }> {
  try {
    deviceId();
    const r = await api<Run>("GET", "/api/grove/runs/current");
    if (r.status === 204) return { configured: true, run: null };
    if (r.status === 200 && r.data) return { configured: true, run: r.data };
  } catch {
    /* offline */
  }
  return { configured: false };
}

export const serverRuns = {
  create: (relaxed = false) => must(api<Run>("POST", "/api/grove/runs", { relaxed })),
  setRelaxed: (runId: string, relaxed: boolean) =>
    must(api<Run>("PATCH", `/api/grove/runs/${runId}`, { relaxed })),
  abandon: (runId: string) => api("POST", `/api/grove/runs/${runId}/abandon`, {}, true),
  perk: (runId: string, perkId: string) =>
    must(api<Run>("POST", `/api/grove/runs/${runId}/perks/${encodeURIComponent(perkId)}`)),
  sprintBonus: (runId: string) => must(api<Run>("POST", `/api/grove/runs/${runId}/sprint-bonus`)),
  /** The name, and the organisation code ("" leaves it); undefined keeps the organisation. */
  rename: (name: string, orgCode?: string) =>
    api("PATCH", "/api/me", orgCode === undefined ? { name } : { name, orgCode }),
  joinOrg: (orgCode: string) => api<{ org?: { code: string; name: string } }>("PATCH", "/api/me", { orgCode }),
};

/**
 * Is this an organisation code? The organisation, "unknown", or "offline" (no server to ask, so
 * the code can't be checked: the game goes on without it).
 */
export async function checkOrgCode(code: string): Promise<{ code: string; name: string } | "unknown" | "offline"> {
  try {
    const r = await api<{ code: string; name: string }>("GET", `/api/orgs?code=${encodeURIComponent(code)}`);
    if (r.status === 200 && r.data) return r.data;
    if (r.status === 404) return "unknown";
  } catch {
    /* offline */
  }
  return "offline";
}

// ── Content: the words the game shows, and the numbers its rules use ─────────

const CONTENT_KEY = "grove.content.v1";
type Saved = { version: number; texts: Record<string, string>; tuning?: Record<string, number> };
let shownVersion: number | null = null;

/** The content version in use now (null: the words and numbers in the code). */
export const contentVersion = () => shownVersion;

/**
 * Puts a content version's words on screen and its numbers into the rules: the given one (a
 * run keeps its version), or the published one. Kept in this browser too, so a reload offline
 * still plays the same way. Resolves with the version in use; on failure the code's (or the
 * saved copy) stay.
 */
export async function loadContent(version?: number | null): Promise<number | null> {
  if (version && version === shownVersion) return shownVersion;
  try {
    const q = version ? `?version=${version}` : "";
    const r = await api<Saved>("GET", `/api/grove/content${q}`);
    if (r.status === 200 && r.data) {
      applyContent(r.data);
      shownVersion = r.data.version;
      try {
        localStorage.setItem(CONTENT_KEY, JSON.stringify(r.data));
      } catch {
        /* storage full: fine */
      }
      return shownVersion;
    }
  } catch {
    /* offline */
  }
  try {
    const saved = JSON.parse(localStorage.getItem(CONTENT_KEY) ?? "null") as Saved | null;
    if (saved && (!version || saved.version === version)) {
      applyContent(saved);
      shownVersion = saved.version;
    }
  } catch {
    /* nothing saved */
  }
  return shownVersion;
}

// ── Recording a level ────────────────────────────────────────────────────────

type Event = { seq: number; type: string; payload: Record<string, unknown>; clientTs: number };

type Attempt = {
  id: Promise<string | null>;
  seq: number;
  queue: Event[];
  sending: Promise<void> | null;
  timer: ReturnType<typeof setTimeout> | null;
  endTs: number | null;
};

let current: Attempt | null = null;

/** Starts recording a level on the server. Actions before the server answers are kept. */
export function beginAttempt(runId: string, level: number) {
  const id = api<{ attemptId: string }>("POST", `/api/grove/runs/${runId}/levels/${level}/attempts`)
    .then((r) => {
      // The run was closed (a facilitator reset the whole game): start again from the top.
      if (r.status === 409 && typeof window !== "undefined") {
        window.location.reload();
        return null;
      }
      if (r.status >= 300 || r.data === null) throw fail(r);
      return r.data.attemptId;
    })
    .catch((err) => {
      console.warn("Grove: couldn't start the level on the server.", err);
      return null;
    });
  current = { id, seq: 0, queue: [], sending: null, timer: null, endTs: null };
  if (typeof window !== "undefined") {
    window.addEventListener("pagehide", flushNow);
    document.addEventListener("visibilitychange", onHidden);
  }
}

function onHidden() {
  if (document.visibilityState === "hidden") flushNow();
}

function flushNow() {
  void flush(true);
}

/** Sends what's queued. Failed sends stay queued and go with the next one. */
async function flush(keepalive = false): Promise<void> {
  const a = current;
  if (!a) return;
  if (a.timer) {
    clearTimeout(a.timer);
    a.timer = null;
  }
  if (a.sending) await a.sending;
  if (!a.queue.length) return;
  const batch = a.queue.slice(0, 300);
  a.sending = (async () => {
    const id = await a.id;
    if (!id) return;
    try {
      const r = await api("POST", `/api/grove/attempts/${id}/events`, { events: batch }, keepalive);
      if (r.status < 300) a.queue.splice(0, batch.length);
    } catch {
      /* offline: try again with the next batch */
    }
  })();
  await a.sending;
  a.sending = null;
}

/** What the server needs from an action: no clock ticks, no copy of the run. */
const SKIP = new Set(["type", "run", "dt", "at"]);
function payloadOf(a: Record<string, unknown>) {
  return Object.fromEntries(Object.entries(a).filter(([k]) => !SKIP.has(k)));
}

/** Records one thing the player did in the level being played. */
export function record(type: string, payload: Record<string, unknown> = {}) {
  const a = current;
  if (!a || type === "tick") return;
  const now = Date.now();
  a.queue.push({ seq: ++a.seq, type, payload, clientTs: now });
  if (type === "$end") a.endTs = now;
  a.timer ??= setTimeout(() => void flush(), 2_000);
}

/** `useReducer` that also records each action for the server (when a level is being recorded). */
export function useRecordedReducer<S, I, A extends { type: string }>(
  reducer: (s: S, a: A) => S,
  initArg: I,
  init: (i: I) => S,
) {
  const [state, dispatch] = useReducer(reducer, initArg, init);
  const recorded = useCallback((a: A) => {
    record(a.type, payloadOf(a as unknown as Record<string, unknown>));
    dispatch(a);
  }, []);
  return [state, recorded] as const;
}

function stop() {
  if (current?.timer) clearTimeout(current.timer);
  current = null;
  if (typeof window !== "undefined") {
    window.removeEventListener("pagehide", flushNow);
    document.removeEventListener("visibilitychange", onHidden);
  }
}

/** Is a level being recorded for the server right now? */
export const recording = () => !!current;

export type Control = {
  paused: boolean;
  by: "all" | "org" | "you" | null;
  extraMs: number;
  /** A facilitator reset this level ("level") or the whole game ("run") from the admin screen. */
  ended?: "level" | "run" | null;
};

/**
 * Asks the server whether a facilitator has paused play for this player, and how much extra
 * time the level being played has. Null when there's no level on the server, or no answer.
 */
export async function pollControl(): Promise<Control | null> {
  const a = current;
  if (!a) return null;
  const id = await a.id;
  if (!id) return null;
  try {
    const r = await api<Control>("GET", `/api/grove/control?attempt=${id}`);
    return r.status === 200 ? r.data : null;
  } catch {
    return null;
  }
}

// ── The facilitator's pause, for the overlay ─────────────────────────────────

let pauseState: { paused: boolean; by: Control["by"] } = { paused: false, by: null };
const pauseListeners = new Set<() => void>();
export const pauseStore = {
  get: () => pauseState,
  set(next: { paused: boolean; by: Control["by"] }) {
    if (next.paused === pauseState.paused && next.by === pauseState.by) return;
    pauseState = next;
    pauseListeners.forEach((l) => l());
  },
  subscribe(l: () => void) {
    pauseListeners.add(l);
    return () => void pauseListeners.delete(l);
  },
};

/**
 * Finishes the level on the server: sends the last actions, then asks the server to replay
 * them and save the result. Resolves with the server's run and outcome.
 */
export async function completeAttempt(reflection: string | undefined, clientOutcome: LevelOutcome) {
  const a = current;
  if (!a) throw new Error("No level is being recorded.");
  const id = await a.id;
  if (!id) throw new Error("The level never started on the server.");
  for (let i = 0; i < 3 && a.queue.length; i++) await flush();
  if (a.queue.length) throw new Error("Couldn't send the level's actions.");
  const res = await must(
    api<{ run: Run; outcome: LevelOutcome; issues: string[] }>(
      "POST",
      `/api/grove/attempts/${id}/complete`,
      { reflection: reflection ?? null, endTs: a.endTs ?? Date.now(), clientOutcome },
    ),
  );
  stop();
  return res;
}

/** The player left the level: the server marks the attempt abandoned. */
export function abandonAttempt() {
  const a = current;
  stop();
  if (!a) return;
  void a.id.then((id) => {
    if (id) void api("POST", `/api/grove/attempts/${id}/abandon`, {}, true);
  });
}

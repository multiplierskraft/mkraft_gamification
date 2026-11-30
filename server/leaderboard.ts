/**
 * The shared Tree of Life leaderboard, kept in Upstash Redis through its REST API. One line per
 * player: their best run, updated after every level of the run they're playing now.
 *
 *   GET  /api/leaderboard?playerId=…&limit=…  → the top players, and where this one stands
 *   POST /api/leaderboard {entry}             → a player's standing after a level
 *
 * Needs KV_REST_API_URL and KV_REST_API_TOKEN (set by Vercel's Upstash integration) or
 * UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN. Without them it answers
 * { configured: false } and the game keeps a board on the player's own device instead.
 */
const BOARD = "tol:players";
const ENTRIES = "tol:player-entries";
/** Only the best this many players are kept. */
const KEEP = 500;
const MAX_LIMIT = 50;

export type BoardEntry = {
  playerId: string;
  runId: string;
  name: string;
  score: number;
  health: number;
  /** Levels finished in this run, 0–5. */
  levels: number;
  /** Set once the run is over. */
  ending: "bloom" | "flicker" | "dark" | null;
  at: number;
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  });

function redis() {
  const url = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token) return null;
  /** Runs commands in one round trip; returns each command's result. */
  return async (commands: (string | number)[][]) => {
    const res = await fetch(`${url.replace(/\/$/, "")}/pipeline`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify(commands),
    });
    if (!res.ok) throw new Error(`Upstash ${res.status}`);
    const out = (await res.json()) as { result?: unknown; error?: string }[];
    const failed = out.find((r) => r.error);
    if (failed) throw new Error(`Upstash: ${failed.error}`);
    return out.map((r) => r.result);
  };
}

/** Healthiest tree first; then more levels done; then points (which never pass 9,999). */
export const rankOf = (e: BoardEntry) => e.health * 100_000 + e.levels * 10_000 + e.score;

const ID = /^p_[\w-]{6,40}$/;
const RUN = /^run_[\w-]{1,40}$/;

/** What a client sends, checked and trimmed; null if it can't be a real standing. */
export function clean(body: unknown): BoardEntry | null {
  if (!body || typeof body !== "object") return null;
  const b = body as Record<string, unknown>;
  const int = (v: unknown, max: number) =>
    typeof v === "number" && Number.isFinite(v) ? Math.max(0, Math.min(max, Math.round(v))) : null;
  const playerId = typeof b.playerId === "string" && ID.test(b.playerId) ? b.playerId : null;
  const runId = typeof b.runId === "string" && RUN.test(b.runId) ? b.runId : null;
  const name =
    typeof b.name === "string"
      ? b.name
           
          .replace(/[\u0000-\u001f<>]/g, "")
          .trim()
          .slice(0, 24)
      : "";
  const health = int(b.health, 100);
  const score = int(b.score, 9_999);
  const levels = int(b.levels, 5);
  const ending =
    b.ending === "bloom" || b.ending === "flicker" || b.ending === "dark" ? b.ending : null;
  if (!playerId || !runId || health === null || score === null || levels === null) return null;
  return { playerId, runId, name: name || "Player", health, score, levels, ending, at: Date.now() };
}

async function standings(
  run: NonNullable<ReturnType<typeof redis>>,
  playerId: string | null,
  limit: number,
) {
  const [ids, rank] = await run([
    ["ZREVRANGE", BOARD, 0, limit - 1],
    ...(playerId ? [["ZREVRANK", BOARD, playerId]] : []),
  ]);
  const list = (ids as string[]) ?? [];
  const want =
    playerId && !list.includes(playerId) && typeof rank === "number" ? [...list, playerId] : list;
  const raw = want.length
    ? ((await run([["HMGET", ENTRIES, ...want]]))[0] as (string | null)[])
    : [];
  const byId = new Map(
    want.map((id, i) => [id, raw[i] ? (JSON.parse(raw[i]!) as BoardEntry) : null]),
  );
  const you = playerId ? byId.get(playerId) : null;
  return {
    configured: true,
    top: list.map((id) => byId.get(id)).filter((e): e is BoardEntry => !!e),
    // Where this player stands, if they're on the board (1 = first).
    you: you && typeof rank === "number" ? { rank: rank + 1, entry: you } : null,
  };
}

export async function handleLeaderboardRequest(request: Request): Promise<Response> {
  const run = redis();
  if (!run) return json({ configured: false });
  try {
    if (request.method === "GET") {
      const q = new URL(request.url).searchParams;
      const id = q.get("playerId");
      const limit = Math.max(1, Math.min(MAX_LIMIT, Number(q.get("limit")) || 10));
      return json(await standings(run, id && ID.test(id) ? id : null, limit));
    }
    if (request.method === "POST") {
      const entry = clean(await request.json().catch(() => null));
      if (!entry) return json({ error: "Not a real standing." }, 400);
      const [prevRaw] = await run([["HGET", ENTRIES, entry.playerId]]);
      const prev = prevRaw ? (JSON.parse(prevRaw as string) as BoardEntry) : null;
      // The run in play always updates its own line; a new run only replaces a better one.
      if (!prev || prev.runId === entry.runId || rankOf(entry) >= rankOf(prev))
        await run([
          ["HSET", ENTRIES, entry.playerId, JSON.stringify(entry)],
          ["ZADD", BOARD, rankOf(entry), entry.playerId],
          // Keep the board to the best few hundred.
          ["ZREMRANGEBYRANK", BOARD, 0, -(KEEP + 1)],
        ]);
      return json(await standings(run, entry.playerId, 10));
    }
    return new Response("Method not allowed", { status: 405 });
  } catch (err) {
    console.error(err);
    return json({ error: "The leaderboard is unavailable right now." }, 502);
  }
}

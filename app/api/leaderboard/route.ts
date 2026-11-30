/**
 * GET  /api/leaderboard?playerId=…&limit=…  → the top players, and where this one stands
 * POST /api/leaderboard {entry}             → a player's standing after a level
 *
 * With Postgres (DATABASE_URL) the board is read from the database, and the server writes each
 * line itself when a level is completed, so a POST from the browser changes nothing: it just
 * answers with the standings. Without Postgres it falls back to the old Upstash Redis board
 * (server/leaderboard.ts), and without that to each player's own device.
 */
import { connection, type NextRequest } from "next/server";

import { handleLeaderboardRequest } from "@/server/leaderboard";
import { dbConfigured, json } from "@/server/grove/http";
import { standings } from "@/server/grove/leaderboard";

async function fromPostgres(req: NextRequest) {
  const q = req.nextUrl.searchParams;
  let playerId = q.get("playerId");
  if (req.method === "POST") {
    const b = (await req.json().catch(() => null)) as { playerId?: unknown } | null;
    playerId = typeof b?.playerId === "string" ? b.playerId : playerId;
  }
  try {
    return json(await standings(Number(q.get("limit")) || 10, playerId));
  } catch (err) {
    console.error(err);
    return json({ error: "The leaderboard is unavailable right now." }, 502);
  }
}

async function route(req: NextRequest) {
  await connection();
  return dbConfigured() ? fromPostgres(req) : handleLeaderboardRequest(req);
}

export const GET = route;
export const POST = route;

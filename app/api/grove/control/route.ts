/**
 * GET /api/grove/control?attempt=ID: asked every few seconds during a level. Is play paused
 * for this player (by a facilitator: for everyone, their organisation, or them), and how much
 * extra time has this attempt been given? { paused, by, extraMs }
 */
import { handler, json } from "@/server/grove/http";
import { controlFor } from "@/server/grove/live";

export const GET = handler(async (req, me) =>
  json(await controlFor(me, req.nextUrl.searchParams.get("attempt"))),
);

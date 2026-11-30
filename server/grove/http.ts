/**
 * Shared plumbing for the Grove's Route Handlers: JSON replies, errors, and the rule that every
 * handler runs at request time and answers { configured: false } when there's no database, so
 * the game falls back to playing in the browser alone.
 */
import "server-only";

import { connection, type NextRequest } from "next/server";

import { HttpError } from "./errors";
import { identify, type Player } from "./identity";

export { HttpError };

export const json = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

export const dbConfigured = () => !!process.env.DATABASE_URL;

/** Reads a JSON body, or {} when there isn't one. Bodies over 64 kB are refused. */
export async function body<T = Record<string, unknown>>(req: Request): Promise<T> {
  const text = await req.text();
  if (text.length > 64_000) throw new HttpError(413, "Too much data.");
  if (!text) return {} as T;
  try {
    return JSON.parse(text) as T;
  } catch {
    throw new HttpError(400, "Not JSON.");
  }
}

type Ctx<P> = { params: Promise<P> };

/**
 * Wraps a handler: request-time only, database required, the player identified, errors turned
 * into JSON. `params` are the route's dynamic segments.
 */
export function handler<P = Record<string, never>>(
  fn: (req: NextRequest, me: Player, params: P) => Promise<Response>,
) {
  return async (req: NextRequest, ctx: Ctx<P>) => {
    await connection();
    if (!dbConfigured()) return json({ configured: false }, 503);
    try {
      const me = await identify(req);
      return await fn(req, me, await ctx.params);
    } catch (err) {
      if (err instanceof HttpError) return json({ error: err.message, ...err.extra }, err.status);
      console.error(err);
      return json({ error: "Something went wrong on the server." }, 500);
    }
  };
}

/** A UUID from the URL, or a 404. */
export function uuidParam(v: string | undefined, what = "Not found.") {
  if (!v || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v))
    throw new HttpError(404, what);
  return v;
}

/** Like `handler`, for routes anyone may read without a player id (content, leaderboard). */
export function openHandler(fn: (req: NextRequest) => Promise<Response>) {
  return async (req: NextRequest) => {
    await connection();
    if (!dbConfigured()) return json({ configured: false }, 503);
    try {
      return await fn(req);
    } catch (err) {
      if (err instanceof HttpError) return json({ error: err.message, ...err.extra }, err.status);
      console.error(err);
      return json({ error: "Something went wrong on the server." }, 500);
    }
  };
}

/**
 * Who is calling. There's no login yet: each browser makes up a random id ("p_…", see
 * lib/game/player.ts) and sends it in the `grove_player` cookie. The first request from a new
 * id creates its user. Anyone who copies that cookie can act as that player, so this is a
 * stand-in until real accounts arrive; nothing here should be trusted for more than a game.
 */
import "server-only";

import { eq } from "drizzle-orm";
import type { NextRequest } from "next/server";

import { db, schema } from "@/server/db";

import { HttpError } from "./errors";

export const PLAYER_COOKIE = "grove_player";
const DEVICE_ID = /^p_[\w-]{6,40}$/;

export type Player = { id: string; displayName: string; deviceId: string };

/** The same rules as the browser: no control characters or angle brackets, at most 24. */
export const cleanName = (name: unknown) =>
  typeof name === "string"
    ? name

        .replace(/[\u0000-\u001f<>]/g, "")
        .replace(/\s+/g, " ")
        .trim()
        .slice(0, 24)
    : "";

/** A plausible email address, lower-cased, or "" when it isn't one. */
export const cleanEmail = (email: unknown) => {
  if (typeof email !== "string") return "";
  const e = email.trim().toLowerCase().slice(0, 254);
  return /^[^\s@<>()",;:]+@[^\s@<>()",;:]+\.[a-z]{2,}$/.test(e) ? e : "";
};

export async function identify(req: NextRequest): Promise<Player> {
  const deviceId = req.cookies.get(PLAYER_COOKIE)?.value ?? req.headers.get("x-grove-player");
  if (!deviceId || !DEVICE_ID.test(deviceId))
    throw new HttpError(401, "No player id. Reload the page to get one.");
  const u = schema.users;
  const [found] = await db()
    .select({ id: u.id, displayName: u.displayName, deviceId: u.deviceId })
    .from(u)
    .where(eq(u.deviceId, deviceId))
    .limit(1);
  if (found) return { ...found, deviceId };
  const [made] = await db()
    .insert(u)
    .values({ deviceId, displayName: "Player" })
    .onConflictDoUpdate({ target: u.deviceId, set: { deviceId } })
    .returning({ id: u.id, displayName: u.displayName });
  return { ...made, deviceId };
}

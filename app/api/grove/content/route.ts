/**
 * GET /api/grove/content            the published content version: every word the game shows
 * GET /api/grove/content?version=N  a given version (a run keeps the version it started with)
 */
import { HttpError, json, openHandler } from "@/server/grove/http";
import { contentFor } from "@/server/grove/texts";

export const GET = openHandler(async (req) => {
  const raw = req.nextUrl.searchParams.get("version");
  const version = raw ? Number(raw) : null;
  if (version !== null && !(Number.isInteger(version) && version > 0))
    throw new HttpError(400, "version must be a whole number.");
  const c = await contentFor(version);
  return c ? json(c) : json({ error: "No content published. Run npm run db:seed." }, 404);
});

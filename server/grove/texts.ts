/**
 * Content versions on the server: their words and numbers, cached (a published version never
 * changes), and the version to use for a new run.
 */
import "server-only";

import { desc, eq } from "drizzle-orm";

import { db, schema } from "@/server/db";

import type { ContentData } from "@/engine/grove/text";
import type { Tuning } from "@/engine/grove/tuning";

import { storedTuning, type ContentConfig } from "./content";
import type { Q } from "./runs";

const cv = schema.contentVersions;
type Loaded = { texts: Record<string, string>; tuning: Tuning };
const cache = new Map<number, Loaded>();

/**
 * A version's words and numbers, for `withContent`; the code's own for no version, or for parts
 * a version was made without. Inside a transaction, pass it as `q`: on Vercel each function
 * has a single connection, so a second one would wait for the transaction forever.
 */
export async function contentDataFor(
  versionId: number | null | undefined,
  q: Q = db(),
): Promise<ContentData> {
  if (!versionId) return {};
  const hit = cache.get(versionId);
  if (hit) return hit;
  const [v] = await q.select({ config: cv.config }).from(cv).where(eq(cv.id, versionId)).limit(1);
  const config = v?.config as Partial<ContentConfig> | undefined;
  const loaded = { texts: config?.texts ?? {}, tuning: storedTuning(config?.tuning) };
  cache.set(versionId, loaded);
  return loaded;
}

export async function publishedVersion() {
  const [v] = await db()
    .select()
    .from(cv)
    .where(eq(cv.status, "published"))
    .orderBy(desc(cv.id))
    .limit(1);
  return v ?? null;
}

/** A version for the game: its words and its numbers. */
export async function contentFor(versionId: number | null) {
  const [v] = versionId
    ? await db().select().from(cv).where(eq(cv.id, versionId)).limit(1)
    : [await publishedVersion()];
  if (!v) return null;
  const config = v.config as Partial<ContentConfig>;
  return {
    version: v.id,
    label: v.label,
    status: v.status,
    publishedAt: v.publishedAt,
    texts: config.texts ?? {},
    tuning: storedTuning(config.tuning),
  };
}

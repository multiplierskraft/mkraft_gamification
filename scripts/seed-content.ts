/**
 * Publishes the words and numbers in the code as a content version, unless the latest published
 * version already has exactly those (and was made from code). Safe to run again. An edited
 * version is kept: new words from the code only fill keys it doesn't have yet.
 * `npm run db:seed -- --force` publishes a fresh copy of the code's words and numbers,
 * replacing any edited version: use it only to undo edits.
 */
import { loadEnvConfig } from "@next/env";
import { desc, eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";

import { defaultTexts } from "../engine/grove/text";
import { defaultTuning } from "../engine/grove/tuning";
import * as schema from "../server/db/schema";
import { publishVersion, storedTuning, type ContentConfig } from "../server/grove/content";

loadEnvConfig(process.cwd());

/** JSON with sorted keys: Postgres JSONB doesn't keep key order. */
const canonical = (v: unknown): string =>
  JSON.stringify(v, (_k, x) =>
    x && typeof x === "object" && !Array.isArray(x)
      ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => (a < b ? -1 : 1)))
      : x,
  );

export async function seedContent(url: string, force = false) {
  const client = postgres(url, { prepare: false, max: 1 });
  const db = drizzle(client, { schema });
  try {
    const cv = schema.contentVersions;
    const [latest] = await db
      .select()
      .from(cv)
      .where(eq(cv.status, "published"))
      .orderBy(desc(cv.id))
      .limit(1);
    const texts = defaultTexts();
    const tuning = defaultTuning();
    const config = latest?.config as Partial<ContentConfig> | undefined;
    if (latest && !force && config?.texts) {
      // Edited content stays: new code words only fill keys it doesn't have yet.
      const missing = Object.keys(texts).filter((k) => !(k in config.texts!));
      const fromCode = latest.label.startsWith("From code");
      const sameAsCode =
        canonical(config.texts) === canonical(texts) && canonical(config.tuning) === canonical(tuning);
      if (!missing.length && (!fromCode || sameAsCode)) {
        console.log(`Content version ${latest.id} is published and up to date.`);
        return;
      }
      if (!fromCode) {
        // Keys the game no longer has are dropped.
        const merged = Object.fromEntries(
          Object.entries({ ...texts, ...config.texts }).filter(([k]) => k in texts),
        );
        const v = await publishVersion(
          db,
          `${latest.label} + ${missing.length} new`,
          merged,
          storedTuning(config.tuning),
        );
        console.log(`Published content version ${v.id}: kept edits, added ${missing.length} new words.`);
        return;
      }
    }
    const v = await publishVersion(
      db,
      `From code, ${new Date().toISOString().slice(0, 10)}`,
      texts,
      tuning,
    );
    console.log(`Published content version ${v.id}: ${v.texts} words, ${v.prompts} prompts.`);
  } finally {
    await client.end();
  }
}

// Run directly (npm run db:seed), not when imported by deploy-db.ts.
if (process.argv[1]?.replaceAll("\\", "/").endsWith("scripts/seed-content.ts")) {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set.");
  seedContent(url, process.argv.includes("--force")).catch((err) => {
    console.error(err);
    process.exit(1);
  });
}

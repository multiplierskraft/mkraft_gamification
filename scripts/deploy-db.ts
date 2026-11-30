/**
 * Runs on Vercel before `next build` (the `vercel-build` script): applies any new migrations
 * and publishes the game content. Vercel marks the database URLs as sensitive, so they can't
 * be read from a laptop; the build is where they're available.
 *
 * Uses the direct (unpooled) connection for migrations, as Neon recommends. Does nothing when
 * no database is configured, so a deploy without one still builds.
 */
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";

import { seedContent } from "./seed-content";

async function main() {
  const url = process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL;
  if (!url) {
    console.log("deploy-db: no DATABASE_URL, skipping migrations.");
    return;
  }
  const client = postgres(url, { max: 1 });
  await migrate(drizzle(client), { migrationsFolder: "server/db/migrations" });
  await client.end();
  console.log("deploy-db: migrations applied.");
  await seedContent(url);
}

main().catch((err) => {
  console.error("deploy-db failed:", err);
  process.exit(1);
});

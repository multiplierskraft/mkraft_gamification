/**
 * The Postgres connection, for Route Handlers and server code only.
 *
 * On Vercel, DATABASE_URL must be the POOLED connection string (Neon: the "-pooler" host).
 * `prepare: false` keeps postgres.js working behind a transaction-mode pooler.
 */
import "server-only";

import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";

import * as schema from "./schema";

type Db = ReturnType<typeof drizzle<typeof schema>>;

// Reuse one client across hot reloads in development.
const cache = globalThis as unknown as { groveDb?: Db };

function connect(): Db {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set. See .env.example.");
  const client = postgres(url, { prepare: false, max: Number(process.env.DB_POOL_MAX) || (process.env.VERCEL ? 3 : 5) });
  return drizzle(client, { schema });
}

/** The database, connected on first use. */
export function db(): Db {
  return (cache.groveDb ??= connect());
}

export { schema };

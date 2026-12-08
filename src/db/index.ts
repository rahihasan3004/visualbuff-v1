import { after } from "next/server";
import { drizzle as drizzlePg, type PostgresJsDatabase } from "drizzle-orm/postgres-js";
import { drizzle as drizzlePglite } from "drizzle-orm/pglite";
import postgres from "postgres";
import { PGlite } from "@electric-sql/pglite";
import * as schema from "./schema";

export type DB = PostgresJsDatabase<typeof schema>;

// With DATABASE_URL set (Neon/Supabase/any Postgres) we use postgres-js.
// Without it, an embedded PGlite database in .data/ lets the app run locally with zero setup.
export const PGLITE_DIR = process.env.PGLITE_DIR ?? ".data/pglite";

function create(): DB {
  const url = process.env.DATABASE_URL;
  if (url) {
    // Supabase's transaction pooler (6543) freezes parallel queries from postgres-js until the function times out,
    // with or without max_pipeline, so always use its session pooler (5432), even if the env var says 6543.
    // Session mode gives each connection a pool slot: one per function on Vercel.
    const client = postgres(url.replace(":6543/", ":5432/"), {
      max: process.env.VERCEL ? 1 : 5,
      prepare: false,
      // Skip downloading the type catalogue on every new connection (204k times a month on Vercel = GBs of egress).
      // Only Postgres array columns need it; the schema uses jsonb instead, so keep it that way.
      fetch_types: false,
      connect_timeout: 10,
      idle_timeout: process.env.VERCEL ? 2 : 20, // each function holds a pool slot while connected
      max_lifetime: 60 * 5,
    });
    g.__close = () => client.end({ timeout: 1 });
    return drizzlePg(client, { schema });
  }
  if (process.env.VERCEL) {
    throw new Error("DATABASE_URL is not set. Add your Postgres connection string in Vercel → Settings → Environment Variables, then redeploy.");
  }
  const client = new PGlite(PGLITE_DIR);
  return drizzlePglite(client, { schema }) as unknown as DB;
}

const g = globalThis as unknown as { __db?: DB; __close?: () => Promise<void>; __pending?: number };

// A paused Vercel function can't run its idle timer, so it would keep its pool slot for minutes. Each request
// gives the slot back once its response is sent. Scripts and work outside a request skip this; idle_timeout covers them.
function releaseAfterRequest() {
  if (!process.env.VERCEL) return;
  try {
    after(async () => {
      g.__pending = (g.__pending ?? 1) - 1;
      if (g.__pending > 0) return; // another request on this function still needs the connection
      const close = g.__close;
      g.__db = g.__close = undefined;
      await close?.().catch(() => {});
    });
    g.__pending = (g.__pending ?? 0) + 1;
  } catch {}
}

// Connect on first use, not on import, so build workers that never query don't open the database.
export const db: DB = new Proxy({} as DB, {
  get(_, prop) {
    const real = (g.__db ??= create());
    const value = Reflect.get(real, prop);
    if (typeof value !== "function") return value;
    const fn = value.bind(real) as (...args: unknown[]) => unknown;
    // Only a real query (a thenable builder) holds the function's pool slot; reading helpers must not count.
    return (...args: unknown[]) => {
      const result = fn(...args);
      if (result && typeof (result as { then?: unknown }).then === "function") releaseAfterRequest();
      return result;
    };
  },
});
export { schema };

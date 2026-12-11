// Applies SQL migrations from ./drizzle to DATABASE_URL, or to the local PGlite database.
import { existsSync, mkdirSync } from "node:fs";
import { drizzle as drizzlePg } from "drizzle-orm/postgres-js";
import { migrate as migratePg } from "drizzle-orm/postgres-js/migrator";
import { drizzle as drizzlePglite } from "drizzle-orm/pglite";
import { migrate as migratePglite } from "drizzle-orm/pglite/migrator";
import postgres from "postgres";
import { PGlite } from "@electric-sql/pglite";

const migrationsFolder = "./drizzle";

// Next loads .env.local for the app; this script runs outside Next, so load it here too (real env vars still win).
if (!process.env.DATABASE_URL && existsSync(".env.local")) process.loadEnvFile(".env.local");

async function main() {
  let url = process.env.DATABASE_URL;
  if (url) {
    url = url.replace("-pooler", ""); // Remove Neon pooler from hostname
    url = url.replace(":6543", ":5432"); // Change port to direct
    const client = postgres(url, { max: 1 });
    await migratePg(drizzlePg(client), { migrationsFolder });
    await client.end();
    console.log("Migrated Postgres database.");
    return;
  }
  if (process.env.VERCEL) {
    throw new Error("DATABASE_URL is not set. Add your Postgres connection string in Vercel → Settings → Environment Variables, then redeploy.");
  }
  const dir = process.env.PGLITE_DIR ?? ".data/pglite";
  mkdirSync(dir, { recursive: true });
  const client = new PGlite(dir);
  await migratePglite(drizzlePglite(client), { migrationsFolder });
  await client.close();
  console.log(`Migrated local PGlite database at ${dir}.`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

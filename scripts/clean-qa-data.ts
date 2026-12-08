// Removes data left behind by QA runs from the local PGlite database (or DATABASE_URL if set).
// Deletes: qa-admin@example.com, qa-user-*@example.com, the "QA Team" plan, the "qa-engine" engine.
import { existsSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import postgres from "postgres";

if (!process.env.DATABASE_URL && existsSync(".env.local")) process.loadEnvFile(".env.local");

const QA_USER = "email = $1 or email like $2";
const QA_PARAMS = ["qa-admin@example.com", "qa-user-%@example.com"];

type Runner = {
  query: (sql: string, params?: unknown[]) => Promise<{ rows: Record<string, unknown>[] }>;
  close: () => Promise<void>;
};

async function connect(): Promise<Runner> {
  const url = process.env.DATABASE_URL;
  if (url) {
    const client = postgres(url, { max: 1 });
    return {
      query: async (sql, params = []) => ({ rows: (await client.unsafe(sql, params as never[])) as Record<string, unknown>[] }),
      close: async () => void (await client.end()),
    };
  }
  const dir = process.env.PGLITE_DIR ?? ".data/pglite";
  if (!existsSync(dir)) throw new Error(`No database found at ${dir}.`);
  const client = new PGlite(dir);
  return {
    query: async (sql, params = []) => {
      const r = await client.query<Record<string, unknown>>(sql, params);
      return { rows: r.rows };
    },
    close: () => client.close(),
  };
}

async function main() {
  const db = await connect();
  try {
    const users = await db.query(`select email from users where ${QA_USER} order by email`, QA_PARAMS);
    const plans = await db.query(`select name from plans where name = $1`, ["QA Team"]);
    const engines = await db.query(`select slug from engines where slug = $1`, ["qa-engine"]);

    console.log("Found:");
    console.log(`  users:   ${users.rows.map((r) => r.email).join(", ") || "none"}`);
    console.log(`  plans:   ${plans.rows.map((r) => r.name).join(", ") || "none"}`);
    console.log(`  engines: ${engines.rows.map((r) => r.slug).join(", ") || "none"}`);

    // Sessions, subscriptions, API keys and OAuth rows cascade from users; engine versions/files cascade from engines.
    const d1 = await db.query(`delete from users where ${QA_USER}`, QA_PARAMS);
    const d2 = await db.query(`delete from plans where name = $1`, ["QA Team"]);
    const d3 = await db.query(`delete from engines where slug = $1`, ["qa-engine"]);

    console.log("Deleted (rows):", {
      users: (d1 as unknown as { affectedRows?: number }).affectedRows ?? "ok",
      plans: (d2 as unknown as { affectedRows?: number }).affectedRows ?? "ok",
      engines: (d3 as unknown as { affectedRows?: number }).affectedRows ?? "ok",
    });
  } finally {
    await db.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

// Loads effect recipes from a Markdown file into the effects table (insert or update by slug).
//   npx tsx scripts/seed-effects.ts "D:/Motion-Graphics/Effects/effects.md"
// File format, one block per effect:
//   === slug
//   name: Text behind the subject
//   category: subject
//   tags: talking-head, reel
//   summary: One line.
//   published: no        (optional: load as a draft)
//   sort: 500            (optional)
//   ---
//   Markdown recipe…
import { existsSync, readFileSync } from "node:fs";
import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import { effects } from "../src/db/schema";

if (!process.env.DATABASE_URL && existsSync(".env.local")) process.loadEnvFile(".env.local");

const CATEGORIES = ["text", "data", "camera", "subject", "transition", "ui", "look", "other"];

function parse(md: string) {
  return md
    .split(/^=== /m)
    .slice(1)
    .map((block, i) => {
      const [head, ...body] = block.split(/^---\s*$/m);
      const [slug, ...lines] = head.trim().split(/\r?\n/);
      const meta = Object.fromEntries(lines.map((l) => [l.slice(0, l.indexOf(":")).trim(), l.slice(l.indexOf(":") + 1).trim()]));
      if (!meta.name || !CATEGORIES.includes(meta.category)) throw new Error(`Block ${i + 1} (${slug}): needs name and a known category`);
      return {
        slug: slug.trim(),
        name: meta.name,
        category: meta.category,
        summary: meta.summary ?? "",
        tags: (meta.tags ?? "").split(",").map((t: string) => t.trim()).filter(Boolean),
        recipe: body.join("---").trim(),
        published: meta.published !== "no",
        sort: meta.sort ? Number(meta.sort) : i,
      };
    });
}

async function main() {
  const file = process.argv[2];
  if (!file || !process.env.DATABASE_URL) throw new Error("Usage: tsx scripts/seed-effects.ts <effects.md> (with DATABASE_URL set)");
  const rows = parse(readFileSync(file, "utf8"));
  const client = postgres(process.env.DATABASE_URL, { max: 1 });
  const db = drizzle(client);
  for (const r of rows) {
    await db.insert(effects).values(r).onConflictDoUpdate({ target: effects.slug, set: { ...r, updatedAt: new Date() } });
  }
  await client.end();
  console.log(`Saved ${rows.length} effects.`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

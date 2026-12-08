// Loads built fonts, resources or caption styles into Packs, kept in the database (see storeFile's fallback).
// Run: npx tsx scripts/seed-packs.ts <folder with packs.json and <slug>/ files>
// Marks the first 20% of each video type for Starter. Safe to run again.
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { and, eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { libraryFiles, libraryItems } from "../src/db/schema";

if (!process.env.DATABASE_URL && existsSync(".env.local")) process.loadEnvFile(".env.local");

type Row = { slug: string; name: string; description: string; tags: string[]; category: string; meta: Record<string, unknown>; files: string[]; published?: boolean };
const TYPES: Record<string, string> = { zip: "application/zip", woff2: "font/woff2", ttf: "font/ttf", webp: "image/webp", json: "application/json", md: "text/markdown" };

async function main() {
  const dir = process.argv[2];
  if (!dir || !process.env.DATABASE_URL) throw new Error("Usage: npx tsx scripts/seed-packs.ts <folder>, with DATABASE_URL set");
  const rows: Row[] = JSON.parse(readFileSync(join(dir, "packs.json"), "utf8"));
  const starter = new Set<string>();
  for (const type of new Set(rows.map((r) => r.tags[0]))) {
    const group = rows.filter((r) => r.tags[0] === type);
    group.slice(0, Math.max(1, Math.round(group.length * 0.2))).forEach((r) => starter.add(r.slug));
  }

  const client = postgres(process.env.DATABASE_URL.replace(":6543/", ":5432/"), { max: 1, prepare: false });
  const db = drizzle(client);
  for (const [sort, r] of rows.entries()) {
    const values = {
      name: r.name,
      description: r.description,
      tags: r.tags,
      published: r.published ?? true,
      sort: 100 + sort,
      meta: { ...r.meta, category: r.category, starter: starter.has(r.slug) },
      updatedAt: new Date(),
    };
    const [existing] = await db.select().from(libraryItems).where(and(eq(libraryItems.kind, "pack"), eq(libraryItems.slug, r.slug)));
    const [item] = existing
      ? await db.update(libraryItems).set({ ...values, version: existing.version + 1 }).where(eq(libraryItems.id, existing.id)).returning()
      : await db.insert(libraryItems).values({ kind: "pack", slug: r.slug, ...values }).returning();
    await db.delete(libraryFiles).where(eq(libraryFiles.itemId, item.id));
    for (const path of r.files) {
      const data = readFileSync(join(dir, r.slug, path));
      await db.insert(libraryFiles).values({ itemId: item.id, path, contentType: TYPES[path.split(".").pop()!], size: data.length, data: data.toString("base64") });
    }
    console.log(`${sort + 1}/${rows.length} ${r.name}${starter.has(r.slug) ? " (Starter)" : ""}`);
  }
  await client.end();
  console.log(`Done: ${rows.length} packs, ${starter.size} in Starter.`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});

// Proves every MCP tool obeys the plan, on a throwaway local database. Run (PowerShell):
// $env:DATABASE_URL=""; $env:PGLITE_DIR="<empty temp folder>"; npx tsx scripts/migrate.ts; npx tsx --conditions=react-server scripts/check-mcp-plans.ts
import assert from "node:assert/strict";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { eq } from "drizzle-orm";
import { db } from "../src/db";
import { effects, libraryFiles, libraryItems, plans, subscriptions, users } from "../src/db/schema";
import { createMcpServer } from "../src/lib/mcp-server";
import { SETUP_VERSION } from "../src/lib/shared-tools";

const pack = async (slug: string, category: string, tag: string) => {
  const [item] = await db.insert(libraryItems).values({ kind: "pack", slug, name: slug, tags: [tag], published: true, meta: { category } }).returning();
  await db.insert(libraryFiles).values({ itemId: item.id, path: "pack.zip", contentType: "application/zip", size: 1, data: "AA==" });
};

async function session(userId: string) {
  const [a, b] = InMemoryTransport.createLinkedPair();
  const server = await createMcpServer(userId);
  const client = new Client({ name: "check", version: "1" });
  await Promise.all([server.connect(a), client.connect(b)]);
  return async (name: string, args: Record<string, unknown> = {}) => {
    const r = await client.callTool({ name, arguments: args });
    return { error: Boolean(r.isError), text: (r.content as { text?: string }[]).map((c) => c.text ?? "").join("\n"), data: r.structuredContent as { packs: { slug: string }[] } | undefined };
  };
}

async function main() {
  const [starter] = await db.insert(plans).values({ name: "Starter", priceLabel: "$5", styleLimit: 1, effectLimit: 1, stripePriceId: "p_starter" }).returning();
  await db.insert(plans).values({ name: "Pro", priceLabel: "$9", stripePriceId: "p_pro" });
  assert.ok(starter);
  for (const s of ["style-a", "style-b"]) await db.insert(libraryItems).values({ kind: "style", slug: s, name: s, published: true });
  for (const s of ["fx-a", "fx-b"]) await db.insert(effects).values({ slug: s, name: s, published: true, recipe: `recipe ${s}` });
  for (let i = 0; i < 20; i++) await pack(`font-${i}`, "fonts", "vox");
  for (let i = 0; i < 10; i++) await pack(`res-${i}`, "resources", "saas");
  await pack("sounds", "sfx", "saas");

  const user = async (email: string, extra: Partial<typeof users.$inferInsert> = {}, price?: string) => {
    const [u] = await db.insert(users).values({ email, setupVersion: SETUP_VERSION, ...extra }).returning();
    if (price) await db.insert(subscriptions).values({ id: `sub_${email}`, userId: u.id, status: "active", priceId: price });
    return session(u.id);
  };
  const lim = await user("starter@test", { pickedStyles: ["style-a"], pickedEffects: ["fx-a"] }, "p_starter");
  const pro = await user("pro@test", {}, "p_pro");
  const comp = await user("comp@test", { compAccess: true });
  const none = await user("none@test");

  // No plan: nothing.
  for (const t of ["list_styles", "list_effects", "list_assets", "get_assets"]) assert.match((await none(t)).text, /no active subscription/, t);

  // Starter: picks only.
  assert.ok(!(await lim("list_styles")).text.includes("style-b"));
  assert.equal((await lim("get_style", { id: "style-b" })).error, true);
  assert.equal((await lim("get_style", { id: "style-b", file: "sound.md" })).error, true);
  // Big styles: top notes inline, the rest in a map, each readable alone; the first answer stays small.
  const [styleA] = await db.select().from(libraryItems).where(eq(libraryItems.slug, "style-a"));
  const note = (path: string, size: number) => ({ itemId: styleA.id, path, contentType: "text/markdown", size, data: Buffer.from(`${path} `.repeat(size / (path.length + 1))).toString("base64") });
  await db.insert(libraryFiles).values([note("DIRECTION.md", 13_000), note("sound.md", 9_000), note("review.md", 30_000), ...Array.from({ length: 20 }, (_, i) => note(`techniques/t${i}.md`, 4_000))]);
  const first = await lim("get_style", { id: "style-a" });
  assert.ok(first.text.length < 60_000, `first answer ${first.text.length} chars`);
  assert.match(first.text, /## DIRECTION\.md/);
  assert.match(first.text, /Read these now[^]*review\.md[^]*Read when a scene needs it[^]*techniques\/t7\.md/);
  assert.ok(!/review\.md.*https?:/.test(first.text), "notes are not download links");
  assert.match((await lim("get_style", { id: "style-a", file: "Techniques/T7.md" })).text, /^# style-a: techniques\/t7\.md/);
  assert.equal((await lim("get_style", { id: "style-a", file: "nope.md" })).error, true);
  // Taste frames: index in the first answer, picked ids as images, same plan gate.
  const bin = (path: string, ct: string, data: string) => ({ itemId: styleA.id, path, contentType: ct, size: data.length, data: Buffer.from(data).toString("base64") });
  await db.insert(libraryFiles).values([bin("taste/index.csv", "text/csv", "id,category,look\ns012,type,big serif\n"), bin("taste/s012.webp", "image/webp", "RIFFxxxxWEBP")]);
  assert.match((await lim("get_style", { id: "style-a" })).text, /Taste library[^]*s012,type,big serif/);
  const tf = await lim("get_style", { id: "style-a", taste: ["S012", "s999"] });
  assert.match(tf.text, /Taste frame s012 \(s012,type,big serif\)[^]*Not found: s999/);
  assert.equal((await lim("get_style", { id: "style-b", taste: ["s012"] })).error, true);
  assert.equal((await lim("start_project", { brief: "a test video", style: "style-b" })).error, true);
  assert.ok(!(await lim("list_effects")).text.includes("fx-b"));
  assert.equal((await lim("get_effect", { id: "fx-b" })).error, true);
  assert.equal((await lim("get_effect", { id: "fx-a" })).error, false);

  // Starter: 20% of packs, every sound.
  const list = (await lim("list_assets")).text;
  assert.equal((list.match(/^- font-/gm) ?? []).length, 4);
  assert.equal((list.match(/^- res-/gm) ?? []).length, 2);
  assert.ok(list.includes("- sounds"));
  assert.match(list, /24 more match/);
  const mine = [...list.matchAll(/^- (font-\d+)/gm)].map((m) => m[1]);
  const lockedFont = [...Array(20).keys()].map((i) => `font-${i}`).find((s) => !mine.includes(s))!;
  assert.equal((await lim("get_assets", { slugs: [lockedFont] })).error, true);
  assert.deepEqual((await lim("get_assets", { slugs: mine })).data!.packs.map((p) => p.slug).sort(), [...mine].sort());
  const mixed = await lim("get_assets", { slugs: [mine[0], lockedFont] });
  assert.deepEqual(mixed.data!.packs.map((p) => p.slug), [mine[0]]);
  assert.match((await lim("account_status")).text, /1 of 2 styles.*4 of 20 fonts.*2 of 10 resource packs/);

  // Pro and Comp: everything, but one call can't pull the whole library.
  for (const full of [pro, comp]) {
    assert.ok((await full("list_styles")).text.includes("style-b"));
    assert.equal((await full("get_effect", { id: "fx-b" })).error, false);
    assert.equal(((await full("list_assets")).text.match(/^- /gm) ?? []).length, 31);
    assert.equal((await full("get_assets", { slugs: [lockedFont] })).error, false);
    assert.equal((await full("get_assets", { category: "fonts" })).error, true, "too wide");
    assert.match((await full("account_status")).text, /every style/);
  }
  console.log("All plan checks passed.");
  process.exit(0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});

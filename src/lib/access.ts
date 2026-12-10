import { memo } from "./memo";
import { count, desc, eq, inArray, or, sql } from "drizzle-orm";
import { db } from "@/db";
import { effects, libraryItems, plans, subscriptions, type Plan, type User } from "@/db/schema";
import { getSettings } from "./settings";
import { starterShare } from "./starter-share";

// "canceling": Whop's status for a member who cancelled but still has paid time left.
export const ACTIVE_STATUSES = ["active", "trialing", "canceling"];
// Logged for analytics only: one flat subscription, no per-plan video limits (videos render on the
// user's own computer, so they cost the site nothing).
export const PROJECT_TOOL = "start_project";

export type Access = {
  active: boolean;
  source: "comp" | "subscription" | null;
  plan: Plan | null;
  periodEnd: Date | null;
  cancelAtPeriodEnd: boolean;
  status: string | null;
};

// A plan matches its current Stripe price or any earlier one (subscribers keep old prices).
export function planForPrice(priceId: string) {
  return db
    .select()
    .from(plans)
    .where(or(eq(plans.stripePriceId, priceId), sql`${plans.legacyPriceIds} @> ${JSON.stringify([priceId])}::jsonb`))
    .limit(1);
}

// Webhooks can be missed, so a subscription whose paid period ended more than this long ago no longer counts.
const EXPIRY_GRACE_MS = 2 * 86400_000;
// A missing end date means the paid period is unknown, so access is refused (fail closed).
const withinPaidPeriod = (end: Date | null) => !!end && end.getTime() + EXPIRY_GRACE_MS > Date.now();

export async function getAccess(user: Pick<User, "id" | "compAccess">): Promise<Access> {
  const subs = await db.select().from(subscriptions).where(eq(subscriptions.userId, user.id)).orderBy(desc(subscriptions.updatedAt));
  // A live plan always wins, so a newer ended membership can't hide it.
  const sub = subs.find((s) => ACTIVE_STATUSES.includes(s.status)) ?? subs[0];
  const subActive = !!sub && ACTIVE_STATUSES.includes(sub.status) && withinPaidPeriod(sub.currentPeriodEnd);
  const [plan] = subActive ? await planForPrice(sub.priceId) : [];

  const base = { status: sub?.status ?? null, cancelAtPeriodEnd: sub?.cancelAtPeriodEnd ?? false };
  if (user.compAccess) return { ...base, active: true, source: "comp", plan: plan ?? null, periodEnd: null };
  if (subActive) return { ...base, active: true, source: "subscription", plan: plan ?? null, periodEnd: sub.currentPeriodEnd };
  return { ...base, active: false, source: null, plan: null, periodEnd: null };
}

export async function activeSubscriberIds(): Promise<Set<string>> {
  const rows = await db
    .select({ userId: subscriptions.userId })
    .from(subscriptions)
    .where(inArray(subscriptions.status, ACTIVE_STATUSES));
  return new Set(rows.map((r) => r.userId));
}

// Slugs the user may use; null means everything. Plans with a pick limit unlock only the user's picks.
export function unlocked(user: Pick<User, "pickedStyles" | "pickedEffects">, access: Access) {
  const plan = access.source === "subscription" ? access.plan : null;
  // Fail closed: a subscriber whose price id matches no plan (renamed price, missed webhook) gets nothing
  // rather than the whole library. Comped users still get everything (their source stays "comp").
  if (access.source === "subscription" && !plan) {
    return { styles: new Set<string>(), effects: new Set<string>(), limitedPacks: true };
  }
  return {
    styles: plan?.styleLimit != null ? new Set(user.pickedStyles) : null,
    effects: plan?.effectLimit != null ? new Set(user.pickedEffects) : null,
    limitedPacks: plan != null && (plan.styleLimit != null || plan.effectLimit != null),
  };
}

// Published items' slug/tags/meta, read by nearly every page and MCP call (16k times a month = ~1 GB egress).
// Kept per server function for 60 s, so admin changes show up within a minute.
const g = globalThis as unknown as { __published?: { at: number; rows: Promise<PublishedRow[]> } };
type PublishedRow = { kind: string; slug: string; tags: string[]; meta: Record<string, unknown> };
function publishedItems() {
  const hit = g.__published;
  if (hit && Date.now() - hit.at < 60_000) return hit.rows;
  const rows = db
    .select({ kind: libraryItems.kind, slug: libraryItems.slug, tags: libraryItems.tags, meta: libraryItems.meta })
    .from(libraryItems)
    .where(eq(libraryItems.published, true))
    .then((r) => r as PublishedRow[]);
  g.__published = { at: Date.now(), rows };
  rows.catch(() => (g.__published = undefined)); // never cache a failure
  return rows;
}

// Limited plans get the share set in Admin → Packs and every sound pack; the rest get all.
export async function starterPacks() {
  const packs = (await publishedItems()).filter((i) => i.kind === "pack");
  return starterShare(packs, (await getSettings()).starter);
}

// Published counts for page headers and plan cards, including what limited plans get.
export async function librarySummary() {
  const items = await publishedItems();
  const packs = items.filter((i) => i.kind === "pack");
  const share = starterShare(packs, (await getSettings()).starter);
  const [{ n: effectCount }] = await memo("effect-count", () => db.select({ n: count() }).from(effects).where(eq(effects.published, true)));
  const inCategory = (c: string) => packs.filter((p) => p.meta.category === c);
  return {
    styles: items.length - packs.length,
    effects: effectCount,
    fonts: inCategory("fonts").length,
    resources: inCategory("resources").length,
    sounds: inCategory("sfx").reduce((n, p) => n + (Number(p.meta.sounds) || 0), 0),
    starterFonts: inCategory("fonts").filter((p) => share.has(p.slug)).length,
    starterResources: inCategory("resources").filter((p) => share.has(p.slug)).length,
  };
}
export type LibrarySummary = Awaited<ReturnType<typeof librarySummary>>;

export async function packFilter(open: { limitedPacks: boolean }) {
  if (!open.limitedPacks) return () => true;
  const share = await starterPacks();
  return (pack: { slug: string; meta: Record<string, unknown> }) => pack.meta.category === "sfx" || share.has(pack.slug);
}

// A multi-month plan's saving against paying the matching monthly plan each month (e.g. 33), or null.
export function savingsOf(plan: Plan, list: Plan[]) {
  const monthly = list.find((m) => m.intervalMonths === 1 && m.styleLimit === plan.styleLimit && m.effectLimit === plan.effectLimit);
  if (plan.intervalMonths <= 1 || !monthly) return null;
  const full = monthly.priceCents * plan.intervalMonths;
  return { pct: Math.round((1 - plan.priceCents / full) * 100), full };
}

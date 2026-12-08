import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { and, desc, eq, inArray, lt, or, sql } from "drizzle-orm";
import { db } from "@/db";
import { effects, libraryItems, pendingMemberships, plans, subscriptions, users, type Plan } from "@/db/schema";
import { ACTIVE_STATUSES, planForPrice } from "./access";
import { sendEmail } from "./notify";
import { getSettings, saveSection } from "./settings";

// Whop is the payment provider: checkout on whop.com, then webhooks turn the plan on here.
// A site plan stores its Whop plan id (plan_…) in plans.stripePriceId, so access checks are unchanged.

const API = "https://api.whop.com/api/v1";
export const WHOP_EVENTS = ["membership.activated", "membership.deactivated", "membership.updated", "membership.cancel_at_period_end_changed"];
export const MANAGE_URL = "https://whop.com/@me/settings/memberships/";

export async function whop<T = Record<string, unknown>>(path: string, body?: unknown, key?: string): Promise<T> {
  const apiKey = key ?? (await getSettings()).whop.apiKey;
  const res = await fetch(`${API}${path}`, {
    method: body ? "POST" : "GET",
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json?.error?.message ?? `Whop API error ${res.status}`);
  return json as T;
}

// Checks the key and creates the webhook to this site once (its secret is only shown on creation).
// Keys without the developer:manage_webhook permission can't, so a secret pasted from Whop's dashboard also works.
export async function connectWhop(apiKey: string, siteUrl: string, pastedSecret = "") {
  const current = (await getSettings()).whop;
  apiKey ||= current.apiKey;
  const account = await whop<{ id: string; title: string }>("/accounts/me", undefined, apiKey);
  let { webhookSecret, webhookId } = current;
  let note = "";
  if (pastedSecret) webhookSecret = pastedSecret;
  else if (!webhookSecret && siteUrl.startsWith("https://")) {
    try {
      const hook = await whop<{ id: string; webhook_secret: string }>(
        "/webhooks",
        { url: `${siteUrl}/api/whop/webhook`, events: WHOP_EVENTS, enabled: true, resource_id: account.id },
        apiKey,
      );
      ({ webhook_secret: webhookSecret, id: webhookId } = hook);
    } catch (e) {
      note = e instanceof Error ? e.message : String(e);
    }
  }
  await saveSection("whop", { apiKey, accountId: account.id, webhookSecret, webhookId });
  return { account: account.title, webhook: Boolean(webhookSecret), note };
}

// Standard Webhooks: HMAC-SHA256 over "id.timestamp.body", keyed with the ws_… secret as given.
export function verifyWhop(body: string, headers: Headers, secret: string, now = Date.now()) {
  const id = headers.get("webhook-id");
  const ts = headers.get("webhook-timestamp");
  const sigs = headers.get("webhook-signature");
  if (!id || !ts || !sigs || Math.abs(now / 1000 - Number(ts)) > 300) return false;
  const want = Buffer.from(createHmac("sha256", secret).update(`${id}.${ts}.${body}`).digest("base64"));
  return sigs.split(" ").some((s) => {
    const got = Buffer.from(s.replace(/^v1,/, ""));
    return got.length === want.length && timingSafeEqual(got, want);
  });
}

type Membership = {
  id: string;
  status: string;
  user?: { email?: string | null } | null;
  plan?: { id: string } | null;
  metadata?: { userId?: string } | null;
  renewal_period_start?: string | null;
  renewal_period_end?: string | null;
  cancel_at_period_end?: boolean;
};

export async function syncMembership(m: Membership) {
  // The checkout carries the site user's id; fall back to the Whop account's email.
  let userId = m.metadata?.userId;
  if (!userId && m.user?.email) {
    const [u] = await db.select({ id: users.id }).from(users).where(eq(sql`lower(${users.email})`, m.user.email.toLowerCase()));
    userId = u?.id;
  }
  if (!userId && m.user?.email && m.plan?.id && (await planForPrice(m.plan.id)).length) {
    // Bought a site plan on Whop before signing up here: keep the latest state until that email makes an account.
    const row = { email: m.user.email.toLowerCase(), data: m, updatedAt: new Date() };
    await db.insert(pendingMemberships).values({ id: m.id, ...row }).onConflictDoUpdate({ target: pendingMemberships.id, set: row });
    return;
  }
  if (!userId || !m.plan?.id) {
    console.warn(`Whop membership ${m.id} has no matching site user`);
    return;
  }
  // The Whop store also sells other products, and their webhooks arrive here too: only site plans count.
  const [sitePlan] = await planForPrice(m.plan.id);
  if (!sitePlan) return;
  const toDate = (s?: string | null) => (s ? new Date(s) : null);
  const values = {
    userId,
    status: m.status,
    priceId: m.plan.id,
    currentPeriodStart: toDate(m.renewal_period_start),
    currentPeriodEnd: toDate(m.renewal_period_end),
    cancelAtPeriodEnd: Boolean(m.cancel_at_period_end),
    updatedAt: new Date(),
  };
  const [before] = await db.select({ status: subscriptions.status }).from(subscriptions).where(eq(subscriptions.id, m.id));
  await db.insert(subscriptions).values({ id: m.id, ...values }).onConflictDoUpdate({ target: subscriptions.id, set: values });
  if (ACTIVE_STATUSES.includes(m.status)) await fillDefaultPicks(userId, sitePlan);

  // Only a real change emails the customer, so Whop's repeated webhooks don't.
  const wasActive = ACTIVE_STATUSES.includes(before?.status ?? "");
  const isActive = ACTIVE_STATUSES.includes(m.status);
  if (wasActive === isActive) return;
  const [user] = await db.select({ email: users.email, name: users.name }).from(users).where(eq(users.id, userId));
  const [plan] = await db.select({ name: plans.name }).from(plans).where(eq(plans.stripePriceId, m.plan.id));
  if (user) await sendEmail(isActive ? "planActive" : "planEnded", user.email, { name: user.name, plan: plan?.name });
}

// Buying straight on Whop (e.g. an affiliate link) skips the site's picker, so a limited plan
// with no picks gets the newest published styles and effects up to its limits.
export async function fillDefaultPicks(userId: string, plan: Plan) {
  const [u] = await db.select({ styles: users.pickedStyles, effects: users.pickedEffects }).from(users).where(eq(users.id, userId));
  if (!u) return;
  const set: { pickedStyles?: string[]; pickedEffects?: string[] } = {};
  if (plan.styleLimit != null && !u.styles.length) {
    const rows = await db.select({ slug: libraryItems.slug }).from(libraryItems)
      .where(and(eq(libraryItems.kind, "style"), eq(libraryItems.published, true)))
      .orderBy(desc(libraryItems.createdAt)).limit(plan.styleLimit);
    set.pickedStyles = rows.map((r) => r.slug);
  }
  if (plan.effectLimit != null && !u.effects.length) {
    const rows = await db.select({ slug: effects.slug }).from(effects)
      .where(eq(effects.published, true)).orderBy(desc(effects.createdAt)).limit(plan.effectLimit);
    set.pickedEffects = rows.map((r) => r.slug);
  }
  if (Object.keys(set).length) await db.update(users).set(set).where(eq(users.id, userId));
}

// Called right after an account is created: turns on any Whop purchase made earlier with this email.
export async function claimPendingMemberships(email: string) {
  // Never lets a problem here block the signup; a row stays until it syncs, so nothing is lost.
  try {
    const rows = await db.select().from(pendingMemberships).where(eq(pendingMemberships.email, email.toLowerCase()));
    for (const r of rows) {
      await syncMembership(r.data as Membership);
      await db.delete(pendingMemberships).where(eq(pendingMemberships.id, r.id));
    }
  } catch (e) {
    console.error("Claiming Whop purchases failed for a new account", e);
  }
}

// Backup for a lost webhook: asks Whop about subscriptions past their end date (or stuck past_due).
// A failed lookup changes nothing, so a Whop outage can't cut anyone off; renewals just get their new date.
export async function reconcileMemberships() {
  const rows = await db
    .select()
    .from(subscriptions)
    .where(or(eq(subscriptions.status, "past_due"), and(inArray(subscriptions.status, ACTIVE_STATUSES), lt(subscriptions.currentPeriodEnd, new Date()))));
  let changed = 0;
  for (const row of rows) {
    try {
      const m = await whop<{ status?: string; plan_id?: string; current_period_start?: string | null; current_period_end?: string | null; cancel_at_period_end?: boolean }>(`/memberships/${row.id}`);
      if (!m.status) continue;
      const end = m.current_period_end ?? row.currentPeriodEnd?.toISOString();
      if (m.status === row.status && end === row.currentPeriodEnd?.toISOString()) continue;
      await syncMembership({
        id: row.id,
        status: m.status,
        plan: { id: m.plan_id ?? row.priceId },
        metadata: { userId: row.userId },
        renewal_period_start: m.current_period_start ?? row.currentPeriodStart?.toISOString(),
        renewal_period_end: end,
        cancel_at_period_end: m.cancel_at_period_end,
      });
      changed++;
    } catch (e) {
      console.error(`Whop reconcile failed for ${row.id}`, e);
    }
  }
  return { checked: rows.length, changed };
}

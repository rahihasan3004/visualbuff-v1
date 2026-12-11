import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { and, desc, eq, inArray, lte, lt, ne, or, sql } from "drizzle-orm";
import { db, type DB } from "@/db";
import { effects, libraryItems, pendingMemberships, plans, subscriptions, users, type Plan } from "@/db/schema";
import { ACTIVE_STATUSES, planForPrice } from "./access";
import { baseUrl } from "./config";
import { sign, verifySignature } from "./crypto";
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
    signal: AbortSignal.timeout(10000),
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
  if (!id || !ts || !sigs || !/^\d+$/.test(ts) || Math.abs(now / 1000 - Number(ts)) > 300) return false;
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
  // Whop API v1 sends variant_id (the plan) and current_period_end; the old names stay as fallbacks.
  variant_id?: string | null;
  metadata?: { userId?: string; expectedPlanId?: string } | null;
  renewal_period_start?: string | null;
  renewal_period_end?: string | null;
  current_period_end?: string | null;
  cancel_at_period_end?: boolean;
  initial_price?: { amount?: string | null } | null;
  renewal_price?: { amount?: string | null } | null;
};

const membershipPlanId = (m: Membership) => m.variant_id?.trim() || m.plan?.id?.trim() || null;
const membershipPeriodEnd = (m: Membership) => m.current_period_end ?? m.renewal_period_end ?? null;

// A metadata user id is a uuid; anything else would make Postgres throw instead of falling back.
const isUuid = (v: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);

async function userIdByEmailById(id: string) {
  const [u] = await db.select({ id: users.id }).from(users).where(eq(users.id, id));
  return u?.id;
}

async function userIdByEmail(email: string) {
  const [u] = await db.select({ id: users.id }).from(users).where(eq(sql`lower(${users.email})`, email));
  return u?.id;
}

// A direct Whop purchase is held for 24 hours: the buyer taps a signed link, sets a password and the plan turns on.
const CLAIM_TTL_MS = 24 * 60 * 60_000;

// The claim payload is signed with APP_SECRET, so the site can check a link without a database column.
function claimToken(membershipId: string, email: string, expiresAt: number) {
  const payload = Buffer.from(JSON.stringify({ m: membershipId, e: email, x: expiresAt })).toString("base64url");
  return `${payload}.${sign(payload)}`;
}

/** Reads a claim link token. Returns null when it was changed, forged or is older than 24 hours. */
export function readClaimToken(token: string): { membershipId: string; email: string } | null {
  const [payload, signature] = token.split(".");
  if (!payload || !signature || !verifySignature(payload, signature)) return null;
  try {
    const { m, e, x } = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as { m?: unknown; e?: unknown; x?: unknown };
    if (typeof m !== "string" || typeof e !== "string" || typeof x !== "number" || x < Date.now()) return null;
    return { membershipId: m, email: e };
  } catch {
    return null;
  }
}

/** The pending purchase a claim link points at, or null when it was already claimed. */
export async function getPendingMembership(membershipId: string, email: string) {
  const [row] = await db
    .select()
    .from(pendingMemberships)
    .where(and(eq(pendingMemberships.id, membershipId), eq(pendingMemberships.email, email.toLowerCase())));
  return row ?? null;
}

// A purchase made straight on Whop has no site account: keep it pending and email a claim link, so the
// buyer confirms the address and sets a password before any plan turns on. Whop repeats webhooks, so the
// email goes out once per purchase.
async function queuePendingClaim(m: Membership, email: string) {
  const [existing] = await db.select({ data: pendingMemberships.data }).from(pendingMemberships).where(eq(pendingMemberships.id, m.id));
  const alreadySent = (existing?.data as (Membership & { claimSentAt?: string }) | undefined)?.claimSentAt;
  const data = { ...m, claimSentAt: alreadySent ?? new Date().toISOString() };
  await db
    .insert(pendingMemberships)
    .values({ id: m.id, email, data, updatedAt: new Date() })
    .onConflictDoUpdate({ target: pendingMemberships.id, set: { email, data, updatedAt: new Date() } });
  if (alreadySent) return;
  const token = claimToken(m.id, email, Date.now() + CLAIM_TTL_MS);
  const link = `${baseUrl()}/claim?token=${encodeURIComponent(token)}&email=${encodeURIComponent(email)}`;
  await sendEmail("claimPurchase", email, { link });
}

export async function syncMembership(m: Membership) {
  // Whop sends no plan id for a 100% discounted (promo code) payment. There is then nothing safe to
  // match, so no access is granted: a free purchase must never unlock a paid plan.
  const planId = membershipPlanId(m);
  if (!planId) {
    console.warn(`Whop membership ${m.id} has no plan id, so no access was granted`);
    return;
  }
  // A checkout from this site names the plan it was made for. A membership for a different plan (an old
  // link, or a swapped variant) must not turn on the plan the user did not pay for.
  const expectedPlanId = m.metadata?.expectedPlanId?.trim() || null;
  if (expectedPlanId && expectedPlanId !== planId) {
    console.warn(`Whop membership ${m.id} is for plan ${planId}, but the checkout expected ${expectedPlanId}; no access was granted`);
    return;
  }
  // Without metadata the purchase came straight from Whop's store, so the plan id must be one of our own
  // plans.stripePriceId values. An unknown product never grants access.
  if (!expectedPlanId) {
    const [own] = await db.select({ id: plans.id }).from(plans).where(eq(plans.stripePriceId, planId));
    if (!own) {
      console.warn(`Whop membership ${m.id} is for plan ${planId}, which is not one of our plans; no access was granted`);
      return;
    }
  }
  // The Whop store also sells other products, and their webhooks arrive here too: only site plans count.
  const [sitePlan] = await planForPrice(planId);
  if (!sitePlan) return;

  // A 100%-off promo code makes both prices zero. That must never unlock a paid plan, so such a
  // membership is treated as free/trial and grants no paid access (a genuine trial is allowed).
  const initialAmount = Number(m.initial_price?.amount ?? NaN);
  const renewalAmount = m.renewal_price?.amount == null ? NaN : Number(m.renewal_price.amount);
  if (initialAmount === 0 && renewalAmount === 0) {
    const isTrial = m.status === "trialing" || /trial/i.test(sitePlan.name ?? "") || /trial/i.test(planId);
    if (!isTrial) {
      console.warn(`Whop membership ${m.id} is free (0 price via promo code), so no paid access was granted`);
      return;
    }
  }

  // A checkout from this site carries the user id, which is the only thing trusted then: the Whop account's
  // email can belong to someone else, so it must never pick a different account.
  const metadataId = m.metadata?.userId?.trim() || null;
  const email = m.user?.email?.trim().toLowerCase() || null;
  let userId: string | undefined;
  if (metadataId) {
    if (isUuid(metadataId)) userId = await userIdByEmailById(metadataId);
    if (!userId) {
      console.warn(`Whop membership ${m.id} names site user ${metadataId}, who does not exist; not using the email`);
      return;
    }
  } else if (email) {
    // Bought straight on Whop's store: use the account with this email, or hold the purchase for a claim link.
    userId = await userIdByEmail(email);
    if (!userId) {
      await queuePendingClaim(m, email);
      return;
    }
  }
  if (!userId) {
    console.warn(`Whop membership ${m.id} has no site user id and no email, so it was not synced`);
    return;
  }
  const toDate = (s?: string | null) => (s ? new Date(s) : null);
  const periodEnd = toDate(membershipPeriodEnd(m));
  // A paid membership always has a period end. Without one the plan would never expire, so the row is
  // stored as inactive and no access is granted.
  let status = m.status;
  if (ACTIVE_STATUSES.includes(status) && !periodEnd) {
    console.warn(`Whop membership ${m.id} is active but has no current_period_end, so it is stored as inactive`);
    status = "inactive";
  }
  // A second purchase replaces the first: cancel the old Whop membership at the provider, so it stops charging.
  // A late webhook for a membership that a newer one already replaced must never cancel or unseat the new one.
  // Cancellation calls are collected here and run AFTER the DB transaction commits (see below).
  let toCancel: string[] = [];
  if (ACTIVE_STATUSES.includes(status)) {
    const old = await db
      .select({ id: subscriptions.id, priceId: subscriptions.priceId, currentPeriodEnd: subscriptions.currentPeriodEnd, status: subscriptions.status })
      .from(subscriptions)
      .where(and(eq(subscriptions.userId, userId), inArray(subscriptions.status, ACTIVE_STATUSES), ne(subscriptions.id, m.id)));
    const superseded = Boolean(
      periodEnd && old.some((row) => row.priceId === planId && row.currentPeriodEnd && row.currentPeriodEnd >= periodEnd),
    );
    if (superseded) {
      // This membership is older than the active one for the same plan: keep it as a closed record only.
      // Cancel the incoming duplicate at Whop so it stops billing (it stays active there otherwise).
      console.warn(`Whop membership ${m.id} is older than the active membership for plan ${planId}; it was stored as inactive`);
      status = "inactive";
      toCancel = [m.id];
    } else {
      // Cancel every replaced membership (same plan or different plan), unless it is already canceled/expired.
      // A failed cancel is logged only; the site must still show the membership the user just paid for.
      toCancel = old
        .filter((row) => row.status !== "canceled" && row.status !== "expired")
        .map((row) => row.id);
    }
  }
  const values = {
    userId,
    status,
    priceId: planId,
    currentPeriodStart: toDate(m.renewal_period_start),
    currentPeriodEnd: periodEnd,
    cancelAtPeriodEnd: Boolean(m.cancel_at_period_end),
    updatedAt: new Date(),
  };
  const [before] = await db.select({ status: subscriptions.status }).from(subscriptions).where(eq(subscriptions.id, m.id));
  // One transaction: the subscription row, the older row it replaces, the pending row and the picks all change
  // together, so a failure half-way can't leave a user with two active rows or a deleted pending purchase.
  await db.transaction(async (tx) => {
    if (ACTIVE_STATUSES.includes(status)) {
      // One active subscription per user (subscriptions_one_active_idx). A newer active membership takes over,
      // so the older row is closed first instead of the insert failing on the unique index.
      await tx
        .update(subscriptions)
        .set({ status: "inactive", updatedAt: new Date() })
        .where(
          and(
            eq(subscriptions.userId, userId),
            inArray(subscriptions.status, ACTIVE_STATUSES),
            ne(subscriptions.id, m.id),
            // A late webhook for an older membership must not switch off a newer one for the same plan.
            periodEnd ? or(lte(subscriptions.currentPeriodEnd, periodEnd), ne(subscriptions.priceId, planId)) : undefined,
          ),
        );
    }
    await tx.insert(subscriptions).values({ id: m.id, ...values }).onConflictDoUpdate({ target: subscriptions.id, set: values });
    // The payment is attached now, so a pending copy (from before accounts were auto-created) is no longer needed.
    await tx.delete(pendingMemberships).where(eq(pendingMemberships.id, m.id));
    if (ACTIVE_STATUSES.includes(status)) await fillDefaultPicks(userId, sitePlan, tx);
  });

  // Cancel the replaced memberships at Whop only after the DB transaction committed, so a DB failure
  // leaves the old membership active instead of cancelling it without saving the new one.
  for (const id of toCancel) {
    try {
      await whop(`/memberships/${id}/cancel`, {});
    } catch (e) {
      console.error(`Whop cancel failed for replaced membership ${id}`, e);
    }
  }

  // Only a real change emails the customer, so Whop's repeated webhooks don't.
  const wasActive = ACTIVE_STATUSES.includes(before?.status ?? "");
  const isActive = ACTIVE_STATUSES.includes(status);
  if (wasActive === isActive) return;
  const [user] = await db.select({ email: users.email, name: users.name }).from(users).where(eq(users.id, userId));
  const [plan] = await db.select({ name: plans.name }).from(plans).where(eq(plans.stripePriceId, planId));
  if (user) await sendEmail(isActive ? "planActive" : "planEnded", user.email, { name: user.name, plan: plan?.name });
}

// Buying straight on Whop (e.g. an affiliate link) skips the site's picker, so a limited plan
// with no picks gets the newest published styles and effects up to its limits.
type Tx = Parameters<Parameters<DB["transaction"]>[0]>[0];

export async function fillDefaultPicks(userId: string, plan: Plan, tx: Tx) {
  const [u] = await tx.select({ styles: users.pickedStyles, effects: users.pickedEffects }).from(users).where(eq(users.id, userId));
  if (!u) return;
  const set: { pickedStyles?: string[]; pickedEffects?: string[] } = {};
  if (plan.styleLimit != null && !u.styles.length) {
    const rows = await tx.select({ slug: libraryItems.slug }).from(libraryItems)
      .where(and(eq(libraryItems.kind, "style"), eq(libraryItems.published, true)))
      .orderBy(desc(libraryItems.createdAt)).limit(plan.styleLimit);
    set.pickedStyles = rows.map((r) => r.slug);
  }
  if (plan.effectLimit != null && !u.effects.length) {
    const rows = await tx.select({ slug: effects.slug }).from(effects)
      .where(eq(effects.published, true)).orderBy(desc(effects.createdAt)).limit(plan.effectLimit);
    set.pickedEffects = rows.map((r) => r.slug);
  }
  if (Object.keys(set).length) await tx.update(users).set(set).where(eq(users.id, userId));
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
      const m = await whop<{
        status?: string;
        variant_id?: string | null;
        plan?: { id?: string } | null;
        plan_id?: string;
        current_period_start?: string | null;
        current_period_end?: string | null;
        renewal_period_end?: string | null;
        cancel_at_period_end?: boolean;
      }>(`/memberships/${row.id}`);
      if (!m.status) continue;
      const end = m.current_period_end ?? m.renewal_period_end ?? row.currentPeriodEnd?.toISOString();
      if (m.status === row.status && end === row.currentPeriodEnd?.toISOString()) continue;
      await syncMembership({
        id: row.id,
        status: m.status,
        variant_id: m.variant_id ?? m.plan?.id ?? m.plan_id ?? row.priceId,
        metadata: { userId: row.userId },
        renewal_period_start: m.current_period_start ?? row.currentPeriodStart?.toISOString(),
        current_period_end: end,
        cancel_at_period_end: m.cancel_at_period_end,
      });
      changed++;
    } catch (e) {
      console.error(`Whop reconcile failed for ${row.id}`, e);
    }
  }

  // A webhook can be lost, so every active membership at Whop is checked too: a paid membership that has no
  // row here is synced now. Only memberships from a site checkout carry a user id, so only those can be added.
  let recovered = 0;
  try {
    const list = await whop<{ data?: unknown[]; memberships?: unknown[] }>("/memberships?status=active&first=100");
    const all = list.data ?? list.memberships ?? [];
    for (const raw of all) {
      const m = raw as Membership;
      if (!m?.id || !membershipPlanId(m) || !m.metadata?.userId) continue;
      const [row] = await db.select({ id: subscriptions.id }).from(subscriptions).where(eq(subscriptions.id, m.id));
      if (row) continue;
      await syncMembership(m);
      recovered++;
    }
  } catch (e) {
    console.error("Whop membership scan failed", e);
  }
  return { checked: rows.length, changed, recovered };
}

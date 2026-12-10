"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { plans, users } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { getAccess } from "@/lib/access";
import { baseUrl } from "@/lib/config";
import { listEffects } from "@/lib/effects";
import { listItems } from "@/lib/library";
import { whopReady } from "@/lib/settings";
import { overLimit } from "@/lib/rate-limit";
import { MANAGE_URL, whop } from "@/lib/whop";

export async function startCheckout(form: FormData) {
  const user = await requireUser("/pricing");
  // Each click opens a Whop checkout, which can be paid more than once: cap it at 5 per 10 minutes.
  if (await overLimit(`checkout:${user.id}`, 5, 600)) redirect("/dashboard?billing=slow");
  if (!(await whopReady())) redirect("/dashboard?billing=unconfigured");
  const access = await getAccess(user);
  if (access.source === "subscription") redirect("/dashboard?billing=already");

  const planId = String(form.get("planId") ?? "");
  const [plan] = await db.select().from(plans).where(and(eq(plans.id, planId), eq(plans.active, true)));
  if (!plan) redirect("/pricing");

  if (!plan.stripePriceId) redirect("/pricing");

  // Limited plans: the customer picks exactly N published styles / effects (or all, if fewer exist).
  // They're locked once subscribed, since checkout is refused while a subscription is active.
  const pick = async (limit: number | null, field: string, slugs: () => Promise<string[]>) => {
    if (limit == null) return [];
    const valid = new Set(await slugs());
    const chosen = [...new Set(form.getAll(field).map(String))].filter((s) => valid.has(s));
    if (chosen.length !== Math.min(limit, valid.size)) redirect(`/pricing/${plan.id}?pick=${field}`);
    return chosen;
  };
  const pickedStyles = await pick(plan.styleLimit, "styles", async () => (await listItems("style", { published: true })).map((i) => i.slug));
  const pickedEffects = await pick(plan.effectLimit, "effects", async () => (await listEffects({ published: true })).map((e) => e.slug));
  await db.update(users).set({ pickedStyles, pickedEffects }).where(eq(users.id, user.id));
  // The user id rides along on the Whop membership, so the webhook knows whose plan to turn on.
  // An affiliate code remembered from an ?a= link (src/proxy.ts) credits that affiliate on Whop. A code Whop
  // doesn't accept (made up, or the affiliate left) must never block the sale, so retry without it.
  // A user's own code is ignored, so nobody can discount their own purchase with a self-referral.
  const rawAffiliate = (await cookies()).get("ms_aff")?.value?.trim();
  const affiliate = rawAffiliate && rawAffiliate.toLowerCase() !== (user.affiliateCode ?? "").trim().toLowerCase() ? rawAffiliate : null;
  // Whop renamed plans to variants: the checkout takes the plan_… ID as variant_id.
  const body = { variant_id: plan.stripePriceId, metadata: { userId: user.id }, redirect_url: `${baseUrl()}/dashboard?billing=success` };
  const create = (extra = {}) => whop<{ purchase_url: string }>("/checkout_configurations", { ...body, ...extra });
  const checkout = affiliate
    ? await create({ affiliate_code: affiliate }).catch((e) => {
        console.warn(`Whop refused affiliate code "${affiliate}": ${e instanceof Error ? e.message : e}`);
        return create();
      })
    : await create();
  redirect(checkout.purchase_url);
}

export async function openBillingPortal() {
  await requireUser("/dashboard");
  redirect(MANAGE_URL);
}

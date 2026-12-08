import { PriceHeadline } from "@/components/landing/price-headline";
import type { Metadata } from "next";
import Link from "next/link";
import { asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { plans } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { getAccess, librarySummary, savingsOf } from "@/lib/access";
import { PlanCard, planButton } from "@/components/plan-card";
import { getSettings } from "@/lib/settings";
import { startCheckout } from "../dashboard/billing-actions";

export const metadata: Metadata = { title: "Pricing", description: "MotionSmith plans for AI motion design: connect Claude, Cursor or Codex by MCP and make motion graphics videos from $5.96 a month." };

export default async function PricingPage() {
  const [user, list, settings, library] = await Promise.all([
    getCurrentUser(),
    db.select().from(plans).where(eq(plans.active, true)).orderBy(asc(plans.sort), asc(plans.name)),
    getSettings(),
    librarySummary(),
  ]);
  const access = user ? await getAccess(user) : null;
  const canPay = Boolean(settings.whop.apiKey);

  return (
    <div className="relative isolate">
      <img src="/landing/scene-price.webp" alt="" aria-hidden className="absolute inset-x-0 top-0 -z-10 h-[46rem] w-full object-cover brightness-150 [mask-image:linear-gradient(to_bottom,#000_40%,transparent)]" />
    <div className="mx-auto max-w-6xl px-4 py-20 sm:px-6">
      <PriceHeadline as="h1" />

      {list.length === 0 ? (
        <div className="panel mt-12 text-muted">Plans are being finalised. Check back soon.</div>
      ) : (
        <div className="mx-auto mt-14 grid max-w-5xl items-center gap-5 md:grid-cols-[1fr_1.15fr_1fr]">
          {list.map((p, i) => {
            const current = access?.source === "subscription" && access.plan?.id === p.id;
            const onSale = canPay && Boolean(p.stripePriceId);
            const save = savingsOf(p, list);
            const btn = planButton(Boolean(save));
            // Plans with pick limits choose their styles and effects on their own page before checkout.
            const picks = p.styleLimit != null || p.effectLimit != null;
            return (
              <PlanCard key={p.id} plan={p} save={save} library={library} tone={i}>
                {current ? (
                  <Link href="/dashboard" className={btn}>Current plan</Link>
                ) : !onSale ? (
                  <button className={btn} disabled>
                    Coming soon
                  </button>
                ) : !user ? (
                  <Link href={`/signup?next=/pricing${picks ? `/${p.id}` : ""}`} className={btn}>Get {p.name}</Link>
                ) : access?.source === "subscription" ? (
                  <Link href="/dashboard" className={btn}>Change plan in billing</Link>
                ) : picks ? (
                  <Link href={`/pricing/${p.id}`} className={btn}>Choose your picks</Link>
                ) : (
                  <form action={startCheckout}>
                    <input type="hidden" name="planId" value={p.id} />
                    <button className={btn}>Get {p.name}</button>
                  </form>
                )}
              </PlanCard>
            );
          })}
        </div>
      )}
      {list.length > 0 && (
        <p className="mt-10 text-center text-xs text-faint">
          By subscribing you agree to the <Link href="/terms" className="underline">terms and licence</Link>.
        </p>
      )}
    </div>
    </div>
  );
}

import type { Metadata } from "next";
import Link from "next/link";
import { desc, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { plans, subscriptions } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { getAccess } from "@/lib/access";
import { getSettings } from "@/lib/settings";
import { SUPPORT_URL } from "@/lib/config";
import { logout } from "@/app/(auth)/actions";
import { openBillingPortal } from "@/app/dashboard/billing-actions";

export const metadata: Metadata = { title: "Account" };

const fmt = (d: Date | null | undefined) => (d ? d.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" }) : "—");
const DAY = 86_400_000;

const STATUS: Record<string, { label: string; tone: string }> = {
  active: { label: "Active", tone: "bg-ok/15 text-ok" },
  trialing: { label: "Trial", tone: "bg-ok/15 text-ok" },
  canceling: { label: "Canceling", tone: "bg-warn/15 text-warn" },
  canceled: { label: "Ended", tone: "bg-white/10 text-paper/60" },
  completed: { label: "Ended", tone: "bg-white/10 text-paper/60" },
};
const badge = (status: string, cancel: boolean) =>
  cancel && status !== "canceled" ? STATUS.canceling : (STATUS[status] ?? { label: status.replace(/_/g, " "), tone: "bg-warn/15 text-warn" });

// Days left and how much of the billing period is used (server time, per request).
function period(start: Date | null, end: Date | null) {
  const now = Date.now();
  return {
    daysLeft: end ? Math.max(0, Math.ceil((end.getTime() - now) / DAY)) : null,
    progress: end && start ? Math.min(100, Math.max(0, ((now - start.getTime()) / (end.getTime() - start.getTime())) * 100)) : null,
  };
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4 border-t border-white/[0.07] py-3.5 text-sm first:border-t-0">
      <dt className="text-muted">{label}</dt>
      <dd className="text-right text-paper">{children}</dd>
    </div>
  );
}

export default async function AccountPage() {
  const user = await requireUser("/account");
  const [access, settings, history] = await Promise.all([
    getAccess(user),
    getSettings(),
    db.select().from(subscriptions).where(eq(subscriptions.userId, user.id)).orderBy(desc(subscriptions.updatedAt)),
  ]);
  const priceIds = [...new Set(history.map((h) => h.priceId))];
  const planRows = priceIds.length ? await db.select().from(plans).where(inArray(plans.stripePriceId, priceIds)) : [];
  const planName = (priceId: string) => planRows.find((p) => p.stripePriceId === priceId || p.legacyPriceIds.includes(priceId))?.name ?? "Plan";

  const current = history.find((h) => ["active", "trialing", "canceling"].includes(h.status));
  const plan = access.plan;
  const billingOn = Boolean(settings.whop.apiKey);
  const end = access.periodEnd;
  const start = current?.currentPeriodStart ?? null;
  const { daysLeft, progress } = period(start, end);
  const ending = access.cancelAtPeriodEnd || access.status === "canceling";
  const initial = (user.name || user.email).trim()[0];
  const state = access.source === "comp" ? STATUS.active : access.status ? badge(access.status, ending) : null;

  return (
    <div className="mx-auto max-w-5xl px-4 py-14 sm:px-6">
      {/* Profile header */}
      <div className="flex items-center gap-5">
        <div className="grid h-16 w-16 shrink-0 place-items-center rounded-full bg-gradient-to-br from-[#FF6619] to-[#a8360a] text-2xl font-semibold uppercase text-white shadow-[0_10px_40px_-10px_#FF6619]">
          {initial}
        </div>
        <div className="min-w-0">
          <h1 className="truncate text-[clamp(1.6rem,3vw,2.2rem)] font-medium leading-tight tracking-[-0.03em]">{user.name || "Your account"}</h1>
          <p className="truncate text-sm text-muted">{user.email}</p>
        </div>
      </div>

      <div className="mt-10 grid grid-cols-1 gap-1.5 lg:grid-cols-5">
        {/* Plan */}
        <section className="panel flex flex-col sm:p-8 lg:col-span-3">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="label">Current plan</p>
              <p className={`text-[clamp(2rem,4vw,2.8rem)] font-medium leading-none tracking-[-0.04em] ${access.active ? "" : "text-muted"}`}>
                {access.active ? (access.source === "comp" ? "Complimentary" : (plan?.name ?? "Active")) : "No active plan"}
              </p>
              {plan && access.source === "subscription" && <p className="mt-2 text-sm text-muted">{plan.priceLabel}</p>}
            </div>
            {state && <span className={`shrink-0 rounded-full px-3 py-1 text-xs font-medium ${state.tone}`}>{state.label}</span>}
          </div>

          {access.source === "subscription" && end && (
            <div className="mt-8">
              <div className="flex items-baseline justify-between text-sm">
                <span className="text-paper">
                  {ending ? "Access ends" : access.status === "trialing" ? "Trial ends" : "Renews"} on <strong className="font-medium">{fmt(end)}</strong>
                </span>
                <span className="text-muted">{daysLeft} {daysLeft === 1 ? "day" : "days"} left</span>
              </div>
              {progress !== null && (
                <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-white/10" role="progressbar" aria-valuenow={Math.round(progress)} aria-valuemin={0} aria-valuemax={100} aria-label="Billing period used">
                  <div className={`h-full rounded-full ${ending ? "bg-warn" : "bg-[#FF6619]"}`} style={{ width: `${progress}%` }} />
                </div>
              )}
              <p className="mt-3 text-xs text-muted">
                {ending
                  ? "Your plan is cancelled and won't renew. You keep full access until the date above; renew any time to continue."
                  : `Renews automatically${plan ? ` every ${plan.intervalMonths === 1 ? "month" : `${plan.intervalMonths} months`}` : ""}. Cancel any time and keep access until the end of the period.`}
              </p>
            </div>
          )}
          {access.source === "comp" && <p className="mt-6 text-sm text-muted">Full access, on the house. Nothing to pay.</p>}
          {!access.active && (
            <p className="mt-6 text-sm text-muted">
              {access.status ? "Your last plan has ended. Renew to let your AI keep making videos." : "Pick a plan to let your AI make videos."}
            </p>
          )}

          <div className="mt-auto flex flex-wrap gap-2 pt-8">
            {!access.active && <Link href="/pricing" className="btn-primary">{access.status ? "Renew plan" : "Choose a plan"}</Link>}
            {billingOn && access.source === "subscription" && (
              <form action={openBillingPortal}>
                <button className={ending ? "btn-primary" : "btn-ghost"}>{ending ? "Renew plan" : "Manage or cancel plan"}</button>
              </form>
            )}
            {access.active && <Link href="/pricing" className="btn-ghost">Compare plans</Link>}
          </div>
        </section>

        {/* Account details */}
        <section className="panel flex flex-col sm:p-8 lg:col-span-2">
          <p className="label">Account details</p>
          <dl className="mt-2">
            <Row label="Name">{user.name || "—"}</Row>
            <Row label="Email"><span className="break-all">{user.email}</span></Row>
            <Row label="Member since">{fmt(user.createdAt)}</Row>
            <Row label="Billing">{billingOn ? "Whop" : "—"}</Row>
          </dl>
          <div className="mt-auto flex flex-wrap gap-2 pt-6">
            <a href={SUPPORT_URL} target="_blank" rel="noreferrer" className="btn-ghost">Get help</a>
            <form action={logout}>
              <button className="btn-ghost">Log out</button>
            </form>
          </div>
        </section>
      </div>

      {/* Billing history */}
      <section className="panel mt-1.5 sm:p-8">
        <p className="label">Billing history</p>
        {history.length ? (
          <div className="mt-2 overflow-x-auto">
            <table className="w-full min-w-[34rem] text-left text-sm">
              <thead className="text-xs uppercase tracking-wider text-muted">
                <tr>
                  <th className="py-3 font-medium">Plan</th>
                  <th className="py-3 font-medium">Period</th>
                  <th className="py-3 font-medium">Status</th>
                </tr>
              </thead>
              <tbody>
                {history.map((h) => {
                  const b = badge(h.status, h.cancelAtPeriodEnd);
                  return (
                    <tr key={h.id} className="border-t border-white/[0.07]">
                      <td className="py-3.5 text-paper">{planName(h.priceId)}</td>
                      <td className="py-3.5 text-muted">
                        {h.currentPeriodStart || h.currentPeriodEnd ? `${fmt(h.currentPeriodStart)} – ${fmt(h.currentPeriodEnd)}` : "—"}
                      </td>
                      <td className="py-3.5">
                        <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${b.tone}`}>{b.label}</span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {billingOn && <p className="mt-4 text-xs text-muted">Receipts and payment methods are in Manage billing (Whop).</p>}
          </div>
        ) : (
          <p className="mt-3 text-sm text-muted">No payments yet.</p>
        )}
      </section>
    </div>
  );
}

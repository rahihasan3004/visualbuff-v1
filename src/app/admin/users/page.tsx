import Link from "next/link";
import { and, asc, count, desc, eq, gte, ilike, inArray, notInArray, or } from "drizzle-orm";
import { db } from "@/db";
import { plans, subscriptions, users, type Plan } from "@/db/schema";
import { ACTIVE_STATUSES } from "@/lib/access";
import { getCurrentUser, isAdmin, requireAdmin } from "@/lib/auth";
import { setUserFlags } from "../actions";
import { ResetPasswordButton } from "../forms";

function Toggle({ id, field, value, label }: { id: string; field: string; value: boolean; label: string }) {
  return (
    <form action={setUserFlags}>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="field" value={field} />
      <input type="hidden" name="value" value={String(!value)} />
      <button className={`pill ${value ? "border-ember/50 text-ember" : "border-line text-faint hover:text-paper"}`}>
        {label}: {value ? "on" : "off"}
      </button>
    </form>
  );
}

// Counts the whole site, not just the rows listed below. Like getAccess, a user's newest subscription decides their plan.
async function loadStats() {
  const since = new Date(Date.now() - 30 * 86400_000);
  const [[{ total }], [{ joined }], comp, subs, allPlans] = await Promise.all([
    db.select({ total: count() }).from(users),
    db.select({ joined: count() }).from(users).where(gte(users.createdAt, since)),
    db.select({ id: users.id }).from(users).where(eq(users.compAccess, true)),
    db.select().from(subscriptions).orderBy(desc(subscriptions.updatedAt)),
    db.select().from(plans).where(eq(plans.active, true)).orderBy(asc(plans.sort)),
  ]);
  const latest = new Map<string, (typeof subs)[number]>();
  for (const s of subs) {
    const prev = latest.get(s.userId);
    if (!prev || (ACTIVE_STATUSES.includes(s.status) && !ACTIVE_STATUSES.includes(prev.status))) latest.set(s.userId, s);
  }
  const paying = [...latest.values()].filter((s) => ACTIVE_STATUSES.includes(s.status));
  const payingIds = new Set(paying.map((s) => s.userId));
  const compOnly = comp.map((u) => u.id).filter((id) => !payingIds.has(id));
  const onPlan = (p: Plan) => paying.filter((s) => s.priceId === p.stripePriceId || p.legacyPriceIds.includes(s.priceId)).map((s) => s.userId);
  // Each tile is also a filter for the list below.
  return [
    { key: "", label: "Total joined", value: total, where: undefined },
    { key: "recent", label: "Joined · 30d", value: joined, where: gte(users.createdAt, since) },
    { key: "free", label: "Free", value: total - paying.length - compOnly.length, where: notInArray(users.id, [...payingIds, ...compOnly]) },
    ...allPlans.map((p) => ({ key: p.id, label: p.name, value: onPlan(p).length, where: inArray(users.id, onPlan(p)) })),
    { key: "comp", label: "Complimentary", value: compOnly.length, where: inArray(users.id, compOnly) },
  ];
}

export default async function AdminUsers(props: PageProps<"/admin/users">) {
  await requireAdmin(); // pages render in parallel with the layout, so each checks before loading data
  const q = await props.searchParams;
  const search = typeof q.q === "string" ? q.q.trim() : "";
  const me = await getCurrentUser();
  const stats = await loadStats();
  const filter = stats.find((s) => s.key === q.show) ?? stats[0];

  const rows = await db
    .select({ user: users, sub: subscriptions, planName: plans.name })
    .from(users)
    .leftJoin(subscriptions, eq(subscriptions.userId, users.id))
    .leftJoin(plans, eq(plans.stripePriceId, subscriptions.priceId))
    .where(and(filter.where, search ? or(ilike(users.email, `%${search}%`), ilike(users.name, `%${search}%`)) : undefined))
    .orderBy(desc(users.createdAt))
    .limit(200);

  // A user can have several subscription rows over time; keep the most relevant one.
  const byUser = new Map<string, (typeof rows)[number]>();
  for (const r of rows) {
    const prev = byUser.get(r.user.id);
    const active = r.sub && ACTIVE_STATUSES.includes(r.sub.status);
    if (!prev || (active && !(prev.sub && ACTIVE_STATUSES.includes(prev.sub.status)))) byUser.set(r.user.id, r);
  }

  return (
    <div className="space-y-5">
    <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
      {stats.map((s) => (
        <Link key={s.label} href={s.key ? `/admin/users?show=${s.key}` : "/admin/users"} aria-current={s === filter ? "true" : undefined} className={`border bg-ink-2 p-5 transition-colors hover:border-paper/50 ${s === filter ? "border-paper" : "border-line"}`}>
          <p className="text-sm text-muted">{s.label}</p>
          <p className="display mt-2 text-5xl">{s.value}</p>
        </Link>
      ))}
    </div>
    <section className="card overflow-x-auto">
      <form className="mb-6 flex gap-2">
        {filter.key && <input type="hidden" name="show" value={filter.key} />}
        <input name="q" defaultValue={search} placeholder="Search email or name" className="input max-w-sm" />
        <button className="btn-ghost">Search</button>
      </form>
      <table className="data-table">
        <thead>
          <tr>
            <th>User</th>
            <th>Joined</th>
            <th>Subscription</th>
            <th>Access</th>
            <th>Voice</th>
          </tr>
        </thead>
        <tbody>
          {[...byUser.values()].map(({ user, sub, planName }) => {
            const active = sub && ACTIVE_STATUSES.includes(sub.status);
            return (
              <tr key={user.id}>
                <td>
                  <p>{user.email}</p>
                  <p className="text-xs text-faint">
                    {user.name ?? ""} {user.googleId ? "· Google" : ""} {user.passwordHash ? "· password" : ""}
                  </p>
                </td>
                <td className="whitespace-nowrap text-muted">{user.createdAt.toLocaleDateString("en-GB")}</td>
                <td>
                  {sub ? (
                    <>
                      <span className={`pill ${active ? "border-ok/40 text-ok" : "border-line text-muted"}`}>{sub.status}</span>
                      <p className="mt-1 text-xs text-faint">
                        {planName ?? sub.priceId}
                        {sub.currentPeriodEnd ? ` · to ${sub.currentPeriodEnd.toLocaleDateString("en-GB")}` : ""}
                      </p>
                    </>
                  ) : (
                    <span className="text-faint">—</span>
                  )}
                </td>
                <td>
                  <div className="flex flex-wrap gap-1.5">
                    <Toggle id={user.id} field="compAccess" value={user.compAccess} label="Comp" />
                    {me?.id !== user.id && <Toggle id={user.id} field="admin" value={isAdmin(user)} label="Admin" />}
                    {me?.id !== user.id && <ResetPasswordButton id={user.id} />}
                  </div>
                </td>
                <td className="text-xs text-muted">{user.voiceProvider === "elevenlabs" && user.elevenlabsKey ? "ElevenLabs (own key)" : "—"}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </section>
    </div>
  );
}

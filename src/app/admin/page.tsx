import { requireAdmin } from "@/lib/auth";
import { count, countDistinct, desc, eq, gte } from "drizzle-orm";
import { db } from "@/db";
import { engines, usageEvents, users } from "@/db/schema";
import { activeSubscriberIds } from "@/lib/access";
import { getUptime } from "@/lib/uptime";
import { SiteStatus } from "./site-status";

const DAYS = 30;

// Totals only: what individual customers ask their AI stays private, even from the admin panel.
async function loadAnalytics() {
  const since = new Date(Date.now() - DAYS * 86400_000);
  const [[{ totalUsers }], [{ compUsers }], subscriberIds, [{ activeUsers }], byEngine] = await Promise.all([
    db.select({ totalUsers: count() }).from(users),
    db.select({ compUsers: count() }).from(users).where(eq(users.compAccess, true)),
    activeSubscriberIds(),
    db.select({ activeUsers: countDistinct(usageEvents.userId) }).from(usageEvents).where(gte(usageEvents.createdAt, since)),
    db
      .select({ name: engines.name, n: count() })
      .from(usageEvents)
      .innerJoin(engines, eq(engines.id, usageEvents.engineId))
      .where(gte(usageEvents.createdAt, since))
      .groupBy(engines.name)
      .orderBy(desc(count())),
  ]);
  return { totalUsers, compUsers, subscriberIds, activeUsers, byEngine };
}

export default async function AdminAnalytics() {
  await requireAdmin(); // pages render in parallel with the layout, so each checks before loading data
  const [{ totalUsers, compUsers, subscriberIds, activeUsers, byEngine }, uptime] = await Promise.all([loadAnalytics(), getUptime()]);

  const stats = [
    { label: "Users", value: totalUsers },
    { label: "Paying subscribers", value: subscriberIds.size },
    { label: "Complimentary", value: compUsers },
    { label: `Active users · ${DAYS}d`, value: activeUsers },
  ];

  return (
    <div className="space-y-5">
      <SiteStatus monitors={uptime} />

      <div className="grid grid-cols-2 gap-px overflow-hidden border border-line bg-line md:grid-cols-4">
        {stats.map((s) => (
          <div key={s.label} className="bg-ink-2 p-5">
            <p className="text-sm text-muted">{s.label}</p>
            <p className="display mt-2 text-5xl">{s.value}</p>
          </div>
        ))}
      </div>

      <section className="card">
        <p className="label">Engine usage · {DAYS}d</p>
        <BarList rows={byEngine.map((r) => ({ label: r.name, n: r.n }))} />
      </section>
    </div>
  );
}

function BarList({ rows }: { rows: { label: string; n: number }[] }) {
  if (!rows.length) return <p className="text-sm text-muted">No data yet.</p>;
  const peak = Math.max(...rows.map((r) => r.n));
  return (
    <ul className="space-y-2.5">
      {rows.map((r) => (
        <li key={r.label} className="text-sm">
          <div className="flex justify-between">
            <span>{r.label}</span>
            <span className="tabular-nums text-muted">{r.n}</span>
          </div>
          <div className="mt-1 h-1 rounded-full bg-line">
            <div className="h-full rounded-full bg-ember" style={{ width: `${(r.n / peak) * 100}%` }} />
          </div>
        </li>
      ))}
    </ul>
  );
}

import type { UptimeEvent, UptimeMonitor } from "@/lib/uptime";

const timeAgo = (at: Date) => {
  const minutes = Math.round((Date.now() - at.getTime()) / 60_000);
  if (minutes < 60) return `${minutes} min ago`;
  if (minutes < 60 * 24) return `${Math.round(minutes / 60)} h ago`;
  const days = Math.round(minutes / (60 * 24));
  return days === 1 ? "yesterday" : `${days} days ago`;
};

const when = (at: Date) => at.toLocaleString("en-GB", { timeZone: "UTC", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) + " UTC";

// The monitors are named after what they watch; these say it in plain words.
const describe = (name: string) =>
  name.includes("/api/health")
    ? { title: "Server and database", hint: "Can the site reach its data?" }
    : { title: "Website", hint: "Can visitors open the site?" };

function Dot({ up }: { up: boolean }) {
  return <span aria-hidden className={`h-2.5 w-2.5 shrink-0 rounded-full ${up ? "bg-ok" : "bg-bad"}`} />;
}

function Incident({ e }: { e: UptimeEvent }) {
  return (
    <li className="flex items-start justify-between gap-3 border-t border-line/60 py-2.5 text-sm">
      <span className="min-w-0">
        <span className="block text-paper">{e.minutes < 1 ? "Down for under a minute" : `Down for ${e.minutes} min`}</span>
        {e.reason && <span className="block text-muted [overflow-wrap:anywhere]">{e.reason}</span>}
      </span>
      <span className="shrink-0 text-right">
        <span className="block text-muted">{timeAgo(e.at)}</span>
        <span className="block text-xs text-faint">{when(e.at)}</span>
      </span>
    </li>
  );
}

function Monitor({ m }: { m: UptimeMonitor }) {
  const { title, hint } = describe(m.name);
  const incidents = m.events.filter((e) => e.down);
  return (
    <div className="min-w-0 rounded-xl border border-line bg-ink p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-medium">{title}</p>
          <p className="text-sm text-muted">{hint}</p>
        </div>
        <span className={`pill shrink-0 ${m.up ? "border-ok/40 text-ok" : "border-bad/40 text-bad"}`}>{m.up ? "Online" : "Offline"}</span>
      </div>
      {m.uptime30 !== null && (
        <p className="mt-5">
          <span className="display text-4xl">{m.uptime30}%</span> <span className="text-sm text-muted">online, last 30 days</span>
        </p>
      )}
      {incidents.length ? (
        <ul className="mt-4">
          {incidents.map((e) => (
            <Incident key={e.at.getTime()} e={e} />
          ))}
        </ul>
      ) : (
        <p className="mt-4 border-t border-line/60 pt-3 text-sm text-muted">No problems recorded.</p>
      )}
    </div>
  );
}

export function SiteStatus({ monitors }: { monitors: UptimeMonitor[] | null }) {
  if (!monitors) {
    return (
      <section className="card">
        <p className="label">Site status</p>
        <p className="text-sm text-muted">Not connected, or UptimeRobot can&apos;t be reached. Add UPTIMEROBOT_API_KEY in Vercel.</p>
      </section>
    );
  }
  const allUp = monitors.every((m) => m.up);
  const last = monitors.flatMap((m) => m.events).filter((e) => e.down).sort((a, b) => b.at.getTime() - a.at.getTime())[0];
  return (
    <section className="card">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <Dot up={allUp} />
        <p className="text-lg font-medium">{allUp ? "Everything is running" : "Something is down"}</p>
        <p className="text-sm text-muted sm:ml-auto">{last ? `Last problem ${timeAgo(last.at)}` : "No recent problems"}</p>
      </div>
      <div className="mt-5 grid grid-cols-1 gap-3 md:grid-cols-2">
        {monitors.map((m) => (
          <Monitor key={m.name} m={m} />
        ))}
      </div>
    </section>
  );
}

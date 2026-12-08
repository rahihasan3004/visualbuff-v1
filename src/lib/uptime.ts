import "server-only";

export type UptimeEvent = { down: boolean; at: Date; minutes: number; reason: string };
export type UptimeMonitor = { name: string; up: boolean; uptime30: number | null; events: UptimeEvent[] };

/** Current status and latest incidents from UptimeRobot; null if no key is set or it can't be reached. */
export async function getUptime(): Promise<UptimeMonitor[] | null> {
  const key = process.env.UPTIMEROBOT_API_KEY;
  if (!key) return null;
  try {
    const res = await fetch("https://api.uptimerobot.com/v2/getMonitors", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ api_key: key, format: "json", logs: 1, logs_limit: 6, custom_uptime_ratios: "30" }),
      signal: AbortSignal.timeout(6000),
      next: { revalidate: 60 },
    });
    const json = await res.json();
    if (json.stat !== "ok") return null;
    return (json.monitors as { friendly_name: string; status: number; custom_uptime_ratio?: string; logs?: { type: number; datetime: number; duration: number; reason?: { detail?: string } }[] }[]).map((m) => ({
      name: m.friendly_name,
      up: m.status === 2,
      uptime30: Number.isNaN(parseFloat(m.custom_uptime_ratio ?? "")) ? null : parseFloat(m.custom_uptime_ratio!),
      events: (m.logs ?? [])
        .filter((l) => l.type === 1 || l.type === 2)
        .map((l): UptimeEvent => ({ down: l.type === 1, at: new Date(l.datetime * 1000), minutes: Math.round(l.duration / 60), reason: l.reason?.detail ?? "" })),
    }));
  } catch {
    return null;
  }
}

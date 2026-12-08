import { sql } from "drizzle-orm";
import { db } from "@/db";
import { notify } from "@/lib/notify";
import { storageStatus } from "@/lib/storage";

export const dynamic = "force-dynamic";

let lastAlert = 0;
const headers = { "cache-control": "no-store" };

// shortcut: this limit is per server function, so a long outage can repeat alerts; a shared limit would need the database that is down.
async function alert(subject: string, text: string) {
  if (Date.now() - lastAlert < 30 * 60_000) return;
  lastAlert = Date.now();
  await notify(subject, text);
}

// The uptime monitor calls this every few minutes. Anything but 200 means the site, database or file storage is down.
export async function GET() {
  try {
    await Promise.race([db.execute(sql`select 1`), new Promise((_, no) => setTimeout(() => no(new Error("timed out")), 8000))]);
  } catch (e) {
    console.error("Health check failed:", e);
    await alert("MotionSmith: database is down", "The health check can't reach the database. Check status.supabase.com and your Supabase project.");
    return Response.json({ ok: false }, { status: 503, headers });
  }
  // The database can still answer while Supabase blocks Storage (e.g. 402 when the free egress quota is used up).
  const status = await storageStatus().catch(() => 0);
  if (status >= 200 && status < 300) return Response.json({ ok: true }, { headers });
  await alert(
    "MotionSmith: file storage is down",
    status === 402
      ? "Supabase blocked Storage: the plan's quota (usually egress) is used up. Customers can't load styles, fonts or packs. Upgrade in Supabase > Billing."
      : `Supabase Storage answered ${status || "nothing"}. Customers may not be able to load files. Check status.supabase.com.`,
  );
  return Response.json({ ok: false, storage: status }, { status: 503, headers });
}

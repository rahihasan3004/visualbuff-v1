import "server-only";
import { createHash } from "node:crypto";
import { lt, sql } from "drizzle-orm";
import { headers } from "next/headers";
import { db } from "@/db";
import { rateLimits } from "@/db/schema";

/** Counts one attempt; true once `key` has gone past `max` attempts in the window. */
export async function overLimit(key: string, max: number, windowSeconds: number) {
  const hashed = createHash("sha256").update(key).digest("hex"); // keeps emails and IPs out of this table
  const [row] = await db
    .insert(rateLimits)
    .values({ key: hashed, resetAt: new Date(Date.now() + windowSeconds * 1000) })
    .onConflictDoUpdate({
      target: rateLimits.key,
      set: {
        hits: sql`case when ${rateLimits.resetAt} < now() then 1 else ${rateLimits.hits} + 1 end`,
        resetAt: sql`case when ${rateLimits.resetAt} < now() then excluded.reset_at else ${rateLimits.resetAt} end`,
      },
    })
    .returning({ hits: rateLimits.hits });
  if (Math.random() < 0.01) await db.delete(rateLimits).where(lt(rateLimits.resetAt, new Date()));
  return row.hits > max;
}

// Vercel sets these headers itself, so visitors can't fake them. x-real-ip wins; x-forwarded-for is the fallback.
export const clientIp = async () => {
  const h = await headers();
  return h.get("x-real-ip") ?? h.get("x-forwarded-for")?.split(",")[0].trim() ?? "unknown";
};

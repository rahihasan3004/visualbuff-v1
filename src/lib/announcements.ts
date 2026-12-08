import "server-only";
import { desc, gt, isNull, or } from "drizzle-orm";
import { db } from "@/db";
import { announcements } from "@/db/schema";

type Announcement = typeof announcements.$inferSelect;

const g = globalThis as unknown as { __announcement?: { at: number; value: Announcement | null } };
const TTL_MS = 60_000; // every page shows this, so a server function asks the database at most once a minute

export async function getAnnouncement() {
  const hit = g.__announcement;
  if (hit && Date.now() - hit.at < TTL_MS) return hit.value;
  const [value = null] = await db
    .select()
    .from(announcements)
    .where(or(isNull(announcements.endsAt), gt(announcements.endsAt, new Date())))
    .orderBy(desc(announcements.createdAt))
    .limit(1);
  g.__announcement = { at: Date.now(), value };
  return value;
}

export const clearAnnouncementCache = () => {
  g.__announcement = undefined;
};

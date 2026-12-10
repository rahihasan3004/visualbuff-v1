"use server";

import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { announcements } from "@/db/schema";
import { clearAnnouncementCache } from "@/lib/announcements";
import { requireAdmin } from "@/lib/auth";

const changed = () => {
  clearAnnouncementCache();
  revalidatePath("/", "layout");
};

export async function saveAnnouncement(form: FormData) {
  await requireAdmin();
  const message = String(form.get("message") ?? "").trim().slice(0, 200);
  const linkUrl = String(form.get("linkUrl") ?? "").trim();
  const amount = Number(form.get("amount"));
  if (!message) throw new Error("Write the announcement first.");
  if (linkUrl && !/^https:\/\/\S+$/.test(linkUrl)) throw new Error("The link must start with https://.");
  if (form.get("amount") !== "" && !(amount > 0)) throw new Error("The duration must be above zero.");
  const hours = form.get("unit") === "hours" ? 1 : 24;
  const endsAt = amount > 0 ? new Date(Date.now() + amount * hours * 3600_000) : null;
  try {
    await db.insert(announcements).values({ message, linkUrl: linkUrl || null, endsAt });
  } catch (e) {
    console.error("Couldn't save the announcement:", e);
    return;
  }
  changed();
}

export async function stopAnnouncement(form: FormData) {
  await requireAdmin();
  await db.update(announcements).set({ endsAt: new Date() }).where(eq(announcements.id, String(form.get("id"))));
  changed();
}

export async function removeAnnouncement(form: FormData) {
  await requireAdmin();
  await db.delete(announcements).where(eq(announcements.id, String(form.get("id"))));
  changed();
}

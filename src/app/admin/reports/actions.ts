"use server";

import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { reports } from "@/db/schema";
import { requireAdmin } from "@/lib/auth";
import { removeStored } from "@/lib/storage";

export async function setReportStatus(form: FormData) {
  await requireAdmin();
  const status = form.get("status") === "resolved" ? "resolved" : "open";
  await db.update(reports).set({ status }).where(eq(reports.id, String(form.get("id"))));
  revalidatePath("/admin/reports");
}

export async function removeReport(form: FormData) {
  await requireAdmin();
  const [row] = await db.delete(reports).where(eq(reports.id, String(form.get("id")))).returning();
  if (row) await removeStored(row.images.filter((u) => !u.startsWith("data:")));
  revalidatePath("/admin/reports");
}

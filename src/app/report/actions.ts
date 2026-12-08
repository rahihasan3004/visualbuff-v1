"use server";

import { randomUUID } from "node:crypto";
import { db } from "@/db";
import { reports } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { baseUrl } from "@/lib/config";
import { notify, sendEmail } from "@/lib/notify";
import { overLimit } from "@/lib/rate-limit";
import { storePrivateFile } from "@/lib/storage";
import { REPORT_CATEGORIES } from "./categories";

export type ReportState = { ok?: boolean; error?: string } | undefined;

const MAX_IMAGE = 1_500_000;

export async function sendReport(_: ReportState, form: FormData): Promise<ReportState> {
  const user = await requireUser("/report");
  const category = String(form.get("category"));
  const message = String(form.get("message") ?? "").trim();
  const files = form.getAll("image").filter((f): f is File => f instanceof File && f.size > 0);
  if (!REPORT_CATEGORIES.includes(category)) return { error: "Pick a category." };
  if (message.length < 10 || message.length > 4000) return { error: "Describe the problem in 10 to 4,000 characters." };
  if (files.length > 3) return { error: "Attach up to 3 images." };
  if (await overLimit(`report:${user.id}`, 5, 3600)) return { error: "You've sent several reports this hour. Please try again later." };

  // The browser turns every picture into a JPEG, so anything else here didn't come from our form.
  const buffers = await Promise.all(files.map(async (f) => Buffer.from(await f.arrayBuffer())));
  if (buffers.some((b) => b.length > MAX_IMAGE || b[0] !== 0xff || b[1] !== 0xd8 || b[2] !== 0xff)) return { error: "One image couldn't be read. Try a different screenshot." };

  // Screenshots can hold customer data, so they are stored privately (never a public URL) and admins read
  // them through /api/admin/reports/image.
  const stored = await Promise.all(buffers.map((b) => storePrivateFile(`private/reports/${randomUUID()}.jpg`, b, "image/jpeg")));
  await db.insert(reports).values({
    userId: user.id,
    email: user.email,
    category,
    message,
    images: stored.map((s) => s.url ?? `data:image/jpeg;base64,${s.data}`),
  });
  await notify(`MotionSmith report: ${category}`, `From ${user.email}\n\n${message.slice(0, 1000)}\n\nOpen: ${baseUrl()}/admin/reports`);
  await sendEmail("reportReceived", user.email, { name: user.name });
  return { ok: true };
}

"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import { baseUrl, SUPPORT_EMAIL_URL } from "@/lib/config";
import { emailCard } from "@/lib/email-shell";
import { EMAIL_TEMPLATES, type EmailKey } from "@/lib/email-templates";
import { sendEmail, sendKitBroadcast } from "@/lib/notify";
import { getSettings, saveSection } from "@/lib/settings";

const keyOf = (form: FormData) => {
  const key = String(form.get("key"));
  if (!(key in EMAIL_TEMPLATES)) throw new Error("Unknown email.");
  return key as EmailKey;
};

// An empty field goes back to the built-in text.
export async function saveEmail(form: FormData) {
  await requireAdmin();
  const field = (k: string, max: number) => String(form.get(k) ?? "").trim().slice(0, max);
  const current = (await getSettings()).emails;
  try {
    await saveSection("emails", { ...current, [keyOf(form)]: { subject: field("subject", 150), heading: field("heading", 150), body: field("body", 2000) } });
  } catch (e) {
    console.error("Couldn't save the email template:", e);
    return;
  }
  revalidatePath("/admin/emails");
}

export async function sendTestEmail(form: FormData) {
  await requireAdmin();
  if (!process.env.ALERT_EMAIL) throw new Error("ALERT_EMAIL isn't set in Vercel.");
  await sendEmail(keyOf(form), process.env.ALERT_EMAIL, { name: "Alex", plan: "Pro", date: "12 December" });
}

export async function sendBroadcast(_: { ok?: string; error?: string } | undefined, form: FormData) {
  await requireAdmin();
  const subject = String(form.get("subject") ?? "").trim().slice(0, 150);
  const body = String(form.get("body") ?? "").trim().slice(0, 20000);
  if (!subject || !body || form.get("confirm") !== "on") return { error: "Add a subject and message, then tick the box." };
  const html = emailCard({ site: baseUrl(), support: SUPPORT_EMAIL_URL, heading: subject, body, footer: "You chose to get VisualBuff updates." });
  try {
    await sendKitBroadcast(subject, html);
    return { ok: "Sent to Kit. Delivery progress shows under Broadcasts in Kit." };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Kit refused the update." };
  }
}

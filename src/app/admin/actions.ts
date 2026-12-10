"use server";

import { revalidatePath } from "next/cache";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { engineVersions, engines, plans, users } from "@/db/schema";
import { requireAdmin } from "@/lib/auth";
import { filesFromZip, importEngineVersion } from "@/lib/engines";

export type FormState = { ok?: string; error?: string } | undefined;

const split = (v: FormDataEntryValue | null, sep: RegExp) =>
  String(v ?? "")
    .split(sep)
    .map((s) => s.trim())
    .filter(Boolean);
const list = (v: FormDataEntryValue | null) => split(v, /[,\n]/);
const lines = (v: FormDataEntryValue | null) => split(v, /\r?\n/);

// ---- Engines ----

export async function uploadEngine(_: FormState, form: FormData): Promise<FormState> {
  await requireAdmin();
  const file = form.get("zip");
  const version = String(form.get("version") ?? "").trim();
  if (!(file instanceof File) || file.size === 0) return { error: "Choose a ZIP file" };
  if (!/^[0-9A-Za-z.+-]{1,40}$/.test(version)) return { error: "Enter a version like 3.6.0" };
  try {
    const { engine, version: v } = await importEngineVersion({
      files: await filesFromZip(await file.arrayBuffer()),
      version,
      notes: String(form.get("notes") ?? ""),
      slug: String(form.get("slug") ?? "").trim() || undefined,
      tags: list(form.get("tags")),
      publish: form.get("publish") === "on",
    });
    revalidatePath("/admin/engines");
    return { ok: `Uploaded ${engine.slug} v${v.version} (${v.fileCount} files) and made it current.` };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Upload failed" };
  }
}

export async function updateEngine(form: FormData) {
  await requireAdmin();
  const id = String(form.get("id"));
  try {
    await db
      .update(engines)
      .set({
        name: String(form.get("name") ?? "").trim() || undefined,
        description: String(form.get("description") ?? "").trim(),
        tags: list(form.get("tags")),
        published: form.get("published") === "on",
      })
      .where(eq(engines.id, id));
  } catch (e) {
    console.error("Couldn't update the engine:", e);
    return;
  }
  revalidatePath("/admin/engines");
  revalidatePath("/");
}

export async function setCurrentVersion(form: FormData) {
  await requireAdmin();
  const engineId = String(form.get("engineId"));
  const versionId = String(form.get("versionId"));
  const [v] = await db
    .select({ id: engineVersions.id })
    .from(engineVersions)
    .where(and(eq(engineVersions.id, versionId), eq(engineVersions.engineId, engineId)));
  if (v) {
    try {
      await db.update(engines).set({ currentVersionId: v.id }).where(eq(engines.id, engineId));
    } catch (e) {
      console.error("Couldn't set the current engine version:", e);
      return;
    }
  }
  revalidatePath("/admin/engines");
}

// ---- Users ----

export async function setUserFlags(form: FormData) {
  const admin = await requireAdmin();
  const id = String(form.get("id"));
  const field = String(form.get("field"));
  const value = form.get("value") === "true";
  try {
    if (field === "compAccess") await db.update(users).set({ compAccess: value }).where(eq(users.id, id));
    // Admins can't demote themselves, so the panel can't lock everyone out.
    if (field === "admin" && id !== admin.id) await db.update(users).set({ role: value ? "admin" : "user" }).where(eq(users.id, id));
  } catch (e) {
    console.error("Couldn't change the user flags:", e);
    return;
  }
  revalidatePath("/admin/users");
}

// ---- Plans ----

const money = z
  .string()
  .trim()
  .regex(/^\d+(\.\d{1,2})?$/, "Price must be a number like 5.99")
  .transform((v) => Math.round(Number(v) * 100));

const formatPrice = (cents: number, currency: string, recurring: boolean, months = 1) => {
  const amount = new Intl.NumberFormat("en-US", { style: "currency", currency: currency.toUpperCase() }).format(cents / 100);
  return recurring ? `${amount} / ${months > 1 ? `${months} months` : "month"}` : amount;
};

const planSchema = z.object({
  name: z.string().trim().min(1).max(60),
  description: z.string().trim().max(300),
  price: money,
  currency: z.string().trim().toLowerCase().regex(/^[a-z]{3}$/, "Currency must be a 3-letter code like usd"),
  sort: z.coerce.number().int().min(0).max(999),
  intervalMonths: z.coerce.number().int().min(1).max(12),
  styleLimit: z.string().trim().regex(/^\d{0,3}$/, "Style limit must be a number or empty"),
  effectLimit: z.string().trim().regex(/^\d{0,3}$/, "Effect limit must be a number or empty"),
  // Whop calls plans "variants" now, but their IDs still start with plan_. Any other character is fine,
  // since Whop's own IDs may contain hyphens; an empty field means the plan has no Whop price yet.
  whopPlanId: z
    .string()
    .trim()
    .refine((v) => v === "" || /^plan_[A-Za-z0-9_-]+$/.test(v), "The Whop price ID starts with plan_ (for example plan_abc123). Leave it empty if this plan has no Whop price yet."),
});

export async function savePlan(_: FormState, form: FormData): Promise<FormState> {
  await requireAdmin();
  const parsed = planSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const d = parsed.data;
  const values = {
    name: d.name,
    description: d.description,
    priceCents: d.price,
    currency: d.currency,
    priceLabel: formatPrice(d.price, d.currency, true, d.intervalMonths),
    intervalMonths: d.intervalMonths,
    styleLimit: d.styleLimit ? Number(d.styleLimit) : null,
    effectLimit: d.effectLimit ? Number(d.effectLimit) : null,
    commercialUse: form.get("commercialUse") === "on",
    sort: d.sort,
    features: lines(form.get("features")),
    active: form.get("active") === "on",
    // The Whop price (plan_…) customers check out with; kept in the old Stripe price column.
    stripePriceId: d.whopPlanId || null,
  };
  const id = String(form.get("id") ?? "");
  try {
    if (id) await db.update(plans).set(values).where(eq(plans.id, id));
    else await db.insert(plans).values(values);
  } catch (e) {
    // stripe_price_id is unique: the same Whop price can't belong to two plans.
    if ((e as { code?: string }).code === "23505") return { error: "That Whop price is already used by another plan." };
    return { error: e instanceof Error ? e.message : "Could not save the plan." };
  }
  const note = id ? "Plan saved." : "Plan created.";
  revalidatePath("/admin/plans");
  revalidatePath("/pricing");
  return { ok: note };
}

"use server";

import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { effects } from "@/db/schema";
import { requireAdmin } from "@/lib/auth";
import { EFFECT_CATEGORIES, effectSlug } from "@/lib/effects";

const list = (v: FormDataEntryValue | null) =>
  String(v ?? "")
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean)
    .slice(0, 20);

function fields(form: FormData) {
  const sort = Math.trunc(Number(form.get("sort") ?? 0));
  const category = String(form.get("category") ?? "");
  return {
    name: String(form.get("name") ?? "").trim().slice(0, 80),
    category: (EFFECT_CATEGORIES as readonly string[]).includes(category) ? category : "other",
    summary: String(form.get("summary") ?? "").trim().slice(0, 500),
    recipe: String(form.get("recipe") ?? "").trim().slice(0, 50_000),
    tags: list(form.get("tags")),
    published: form.get("published") === "on",
    sort: Number.isFinite(sort) ? Math.min(999, Math.max(0, sort)) : 0,
  };
}

export async function saveEffect(form: FormData) {
  await requireAdmin();
  const id = String(form.get("id") ?? "");
  const values = fields(form);
  if (!values.name) return;
  try {
    if (id) {
      await db.update(effects).set({ ...values, updatedAt: new Date() }).where(eq(effects.id, id));
    } else {
      const slug = effectSlug(String(form.get("slug") ?? "") || values.name);
      if (!slug) return;
      await db
        .insert(effects)
        .values({ slug, ...values })
        .onConflictDoUpdate({ target: effects.slug, set: { ...values, updatedAt: new Date() } });
    }
  } catch (e) {
    console.error("Couldn't save the effect:", e);
    return;
  }
  revalidatePath("/admin/effects");
  revalidatePath("/");
}

export async function removeEffect(form: FormData) {
  await requireAdmin();
  try {
    await db.delete(effects).where(eq(effects.id, String(form.get("id"))));
  } catch (e) {
    console.error("Couldn't delete the effect:", e);
    return;
  }
  revalidatePath("/admin/effects");
  revalidatePath("/");
}

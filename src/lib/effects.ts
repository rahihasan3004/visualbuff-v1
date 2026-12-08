import { memo } from "./memo";
import "server-only";
import { and, asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { effects } from "@/db/schema";
import { slugify } from "./library";

// Effect recipes (Admin → Effects; MCP list_effects / get_effect).

export const EFFECT_CATEGORIES = ["text", "data", "camera", "subject", "transition", "ui", "look", "other"] as const;
export type EffectCategory = (typeof EFFECT_CATEGORIES)[number];
export const EFFECT_LABELS: Record<EffectCategory, string> = {
  text: "Text effects",
  data: "Numbers, charts & data",
  camera: "Camera moves",
  subject: "Subject cut-out (behind / around the person)",
  transition: "Transitions",
  ui: "UI & app screens",
  look: "Colour & look",
  other: "Other",
};

export const effectSlug = slugify;

export async function listEffects(opts: { published?: boolean; category?: string; tag?: string } = {}) {
  const query = () => db
    .select()
    .from(effects)
    .where(and(...(opts.published ? [eq(effects.published, true)] : []), ...(opts.category ? [eq(effects.category, opts.category)] : [])))
    .orderBy(asc(effects.sort), asc(effects.name));
  const rows = opts.published ? await memo(`effects:${opts.category ?? ""}`, query) : await query();
  const tag = opts.tag?.toLowerCase().trim();
  return tag ? rows.filter((e) => e.tags.some((t) => t.toLowerCase().includes(tag)) || e.name.toLowerCase().includes(tag)) : rows;
}

export async function getEffect(slug: string, opts: { published?: boolean } = { published: true }) {
  const [row] = await db
    .select()
    .from(effects)
    .where(and(eq(effects.slug, effectSlug(slug)), ...(opts.published ? [eq(effects.published, true)] : [])));
  return row ?? null;
}

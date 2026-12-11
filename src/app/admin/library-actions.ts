"use server";

import { revalidatePath } from "next/cache";
import { eq, isNotNull } from "drizzle-orm";
import { del, head } from "@vercel/blob";
import { db } from "@/db";
import { libraryItems, plans } from "@/db/schema";
import { requireAdmin } from "@/lib/auth";
import { listEffects } from "@/lib/effects";
import { fontPreview } from "@/lib/font-preview";
import { saveSection } from "@/lib/settings";
import { VIDEO_TYPES } from "@/lib/video-types";
import { deleteItem, importPack, importShelfZip, PACK_CATEGORIES, SHELVES, type ImportResult, type PackCategory, type ShelfKind } from "@/lib/library";
import { blobEnabled, deleteSupabaseUpload, readSupabaseUpload, signSupabaseUpload, supabasePublicUrl, supabaseStorageEnabled } from "@/lib/storage";

export type LibraryFormState = { ok?: string; error?: string } | undefined;

const list = (v: FormDataEntryValue | null) =>
  String(v ?? "")
    .split(/[,\n]/)
    .map((s) => s.trim())
    .filter(Boolean);

const adminPath = (kind: ShelfKind | "pack") => (kind === "pack" ? "/admin/packs" : "/admin/styles");

function refresh(kind: ShelfKind | "pack") {
  revalidatePath(adminPath(kind));
  if (kind !== "pack") revalidatePath(SHELVES[kind].path);
}

function summary(r: ImportResult, what: string) {
  return (
    `Saved ${what} "${r.item.slug}" (${r.files} file${r.files === 1 ? "" : "s"}${r.item.version > 1 ? `, version ${r.item.version}` : ""}).` +
    (r.item.published ? "" : " It's hidden until you tick Published.") +
    (r.skipped.length ? ` Skipped unsupported files: ${r.skipped.slice(0, 5).join(", ")}${r.skipped.length > 5 ? "…" : ""}.` : "")
  );
}

// Only ZIPs this site uploaded to its own Blob store are fetched (never arbitrary URLs).
async function fromBlob(url: string) {
  if (!blobEnabled()) throw new Error("Vercel Blob isn't connected.");
  const u = new URL(url);
  if (u.protocol !== "https:" || !u.hostname.endsWith(".blob.vercel-storage.com") || !u.pathname.startsWith("/uploads/")) {
    throw new Error("Unexpected upload address.");
  }
  return head(url);
}

// One-time link for the admin's browser to upload a big ZIP straight to Supabase Storage.
export async function signZipUpload(fileName: string): Promise<{ key: string; uploadUrl: string } | { error: string }> {
  await requireAdmin();
  if (!supabaseStorageEnabled()) return { error: "Supabase Storage isn't set up (SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY)." };
  try {
    return await signSupabaseUpload(fileName);
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Couldn't start the upload" };
  }
}

// Small ZIPs (or any size when testing locally) come through the form itself.
export async function uploadShelfItem(_: LibraryFormState, form: FormData): Promise<LibraryFormState> {
  await requireAdmin();
  const kind: ShelfKind = "style";
  const label = SHELVES[kind].label.toLowerCase();
  try {
    const opts = { kind, slug: String(form.get("slug") ?? "").trim() || undefined, tags: list(form.get("tags")), publish: form.get("publish") === "on" };
    const blobUrl = String(form.get("blobUrl") ?? "");
    const uploadKey = String(form.get("uploadKey") ?? "");
    let r: ImportResult;
    if (uploadKey) {
      try {
        r = await importShelfZip({ ...opts, zip: await readSupabaseUpload(uploadKey) });
      } finally {
        await deleteSupabaseUpload(uploadKey);
      }
    } else if (blobUrl) {
      await fromBlob(blobUrl);
      const res = await fetch(blobUrl);
      if (!res.ok) throw new Error(`Couldn't read the uploaded ZIP (${res.status}).`);
      try {
        r = await importShelfZip({ ...opts, zip: Buffer.from(await res.arrayBuffer()) });
      } finally {
        await del(blobUrl).catch(() => {});
      }
    } else {
      const file = form.get("zip");
      if (!(file instanceof File) || file.size === 0) return { error: "Choose a ZIP file." };
      r = await importShelfZip({ ...opts, zip: Buffer.from(await file.arrayBuffer()) });
    }
    refresh(kind);
    return { ok: summary(r, label) };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Upload failed" };
  }
}

export async function uploadPack(_: LibraryFormState, form: FormData): Promise<LibraryFormState> {
  await requireAdmin();
  const category = String(form.get("category") ?? "other");
  if (!(PACK_CATEGORIES as readonly string[]).includes(category)) return { error: "Pick a category." };
  const name = String(form.get("name") ?? "").trim().slice(0, 80);
  if (!name) return { error: "Give the pack a name." };
  try {
    const opts = {
      name,
      slug: String(form.get("slug") ?? "").trim() || name,
      description: String(form.get("description") ?? "").trim().slice(0, 500),
      category: category as PackCategory,
      tags: list(form.get("tags")),
      publish: form.get("publish") === "on",
    };
    const blobUrl = String(form.get("blobUrl") ?? "");
    const uploadKey = String(form.get("uploadKey") ?? "");
    let r: ImportResult;
    if (uploadKey) {
      // The pack ZIP stays where the browser put it; the Companion downloads it from there.
      if (!/^uploads\/[\w.-]+$/.test(uploadKey)) throw new Error("Unexpected upload address.");
      try {
        r = await importPack({ ...opts, blob: { url: supabasePublicUrl(uploadKey), size: Number(form.get("uploadSize")) || 0 } });
      } catch (e) {
        // The save failed, so remove the uploaded ZIP instead of leaving it behind.
        await deleteSupabaseUpload(uploadKey);
        throw e;
      }
    } else if (blobUrl) {
      const meta = await fromBlob(blobUrl);
      try {
        r = await importPack({ ...opts, blob: { url: blobUrl, size: meta.size } });
      } catch (e) {
        // The save failed, so delete the ZIP already uploaded to Blob instead of letting it leak.
        await del(blobUrl).catch(() => {});
        throw e;
      }
    } else {
      const file = form.get("zip");
      if (!(file instanceof File) || file.size === 0) return { error: "Choose a ZIP file." };
      r = await importPack({ ...opts, zip: Buffer.from(await file.arrayBuffer()) });
    }
    refresh("pack");
    return { ok: summary(r, "pack") };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Upload failed" };
  }
}

// One reviewed pack from a bulk ZIP. The browser already put its files in Supabase Storage under uploads/.
export async function saveBulkPack(input: {
  uploadKey: string;
  size: number;
  previewKey: string | null;
  slug: string;
  name: string;
  description: string;
  category: "fonts" | "resources";
  videoType: string;
  meta: Record<string, unknown>;
}): Promise<LibraryFormState> {
  await requireAdmin();
  try {
    if (!/^uploads\/[\w.-]+$/.test(input.uploadKey)) throw new Error("Unexpected upload address.");
    if (!["fonts", "resources"].includes(input.category)) throw new Error("Pick a category.");
    if (!(VIDEO_TYPES as readonly string[]).includes(input.videoType)) throw new Error(`Pick a video type for ${input.name}.`);
    if (input.category === "fonts" && !["OFL", "Apache-2.0"].includes(String(input.meta.license))) throw new Error(`${input.name} has no redistribution licence.`);
    const previews = [];
    if (input.previewKey) {
      const data = await readSupabaseUpload(input.previewKey);
      await deleteSupabaseUpload(input.previewKey);
      previews.push(input.category === "fonts" ? await fontPreview(data, input.meta.reservedName === true) : { path: "preview.webp", data, contentType: "image/webp" });
    }
    await importPack({
      slug: input.slug,
      name: input.name.trim().slice(0, 80),
      description: input.description.trim().slice(0, 500),
      category: input.category,
      tags: [input.videoType],
      publish: true,
      blob: { url: supabasePublicUrl(input.uploadKey), size: input.size },
      meta: input.meta,
      previews,
    });
    return { ok: input.name };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Import failed" };
  }
}

export async function finishBulkImport() {
  await requireAdmin();
  refresh("pack");
  revalidatePath("/fonts");
  revalidatePath("/resources");
}

export async function saveStarterShare(form: FormData) {
  await requireAdmin();
  const pct = (k: string) => Math.min(100, Math.max(0, Math.round(Number(form.get(k)) || 0)));
  const share = { fonts: pct("fonts"), resources: pct("resources") };
  await saveSection("starter", share);
  const available = (await listEffects({ published: true })).length;
  const effectLimit = Math.min(available, Math.max(1, Math.round(Number(form.get("effects")) || 1)));
  await db.update(plans).set({ effectLimit }).where(isNotNull(plans.effectLimit));
  for (const path of ["/admin/packs", "/fonts", "/resources", "/pricing", "/"]) revalidatePath(path);
}

export async function updateLibraryItem(form: FormData) {
  await requireAdmin();
  const id = String(form.get("id"));
  const [item] = await db.select().from(libraryItems).where(eq(libraryItems.id, id));
  if (!item) return;
  const sort = Math.trunc(Number(form.get("sort") ?? 0));
  const category = String(form.get("category") ?? "");
  try {
    await db
    .update(libraryItems)
    .set({
      name: String(form.get("name") ?? "").trim().slice(0, 80) || item.name,
      description: String(form.get("description") ?? "").trim().slice(0, 500),
      tags: list(form.get("tags")),
      published: form.get("published") === "on",
      sort: Number.isFinite(sort) ? Math.min(999, Math.max(0, sort)) : 0,
      ...(item.kind === "pack" && (PACK_CATEGORIES as readonly string[]).includes(category) ? { meta: { ...item.meta, category } } : {}),
      updatedAt: new Date(),
    })
    .where(eq(libraryItems.id, id));
  } catch (e) {
    console.error("Couldn't update the library item:", e);
    return;
  }
  refresh(item.kind);
}

export async function removeLibraryItem(form: FormData) {
  await requireAdmin();
  const id = String(form.get("id"));
  const [item] = await db.select({ kind: libraryItems.kind }).from(libraryItems).where(eq(libraryItems.id, id));
  if (!item) return;
  try {
    await deleteItem(id);
  } catch (e) {
    console.error("Couldn't delete the library item:", e);
    return;
  }
  refresh(item.kind);
}

"use server";

import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { tutorialFolders, tutorials } from "@/db/schema";
import { requireAdmin } from "@/lib/auth";
import { youtubeId } from "@/lib/tutorials";

const sortOf = (form: FormData) => {
  const n = Math.trunc(Number(form.get("sort") ?? 0));
  return Number.isFinite(n) ? Math.min(999, Math.max(0, n)) : 0;
};

function refresh() {
  revalidatePath("/admin/tutorials");
  revalidatePath("/tutorials");
}

export async function saveTutorial(form: FormData) {
  await requireAdmin();
  const id = String(form.get("id") ?? "");
  const title = String(form.get("title") ?? "").trim().slice(0, 160);
  const video = youtubeId(String(form.get("url") ?? ""));
  if (!title || !video) return;
  const folder = String(form.get("folderId") ?? "");
  const values = { title, youtubeId: video, folderId: folder || null, sort: sortOf(form), published: form.get("published") === "on" };
  try {
    if (id) await db.update(tutorials).set(values).where(eq(tutorials.id, id));
    else await db.insert(tutorials).values(values);
  } catch (e) {
    console.error("Couldn't save the tutorial:", e);
    return;
  }
  refresh();
}

export async function removeTutorial(form: FormData) {
  await requireAdmin();
  await db.delete(tutorials).where(eq(tutorials.id, String(form.get("id"))));
  refresh();
}

export async function saveFolder(form: FormData) {
  await requireAdmin();
  const id = String(form.get("id") ?? "");
  const name = String(form.get("name") ?? "").trim().slice(0, 80);
  if (!name) return;
  try {
    if (id) await db.update(tutorialFolders).set({ name, sort: sortOf(form) }).where(eq(tutorialFolders.id, id));
    else await db.insert(tutorialFolders).values({ name, sort: sortOf(form) });
  } catch (e) {
    console.error("Couldn't save the folder:", e);
    return;
  }
  refresh();
}

// Videos in a deleted folder stay, ungrouped (the foreign key sets folder_id to null).
export async function removeFolder(form: FormData) {
  await requireAdmin();
  await db.delete(tutorialFolders).where(eq(tutorialFolders.id, String(form.get("id"))));
  refresh();
}

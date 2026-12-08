import { memo } from "./memo";
import "server-only";
import { asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { tutorialFolders, tutorials } from "@/db/schema";

// Tutorial videos (Admin → Tutorials; public /tutorials).

// The 11-character video id from any YouTube link (watch, youtu.be, shorts, embed, live) or a bare id; null if none.
export function youtubeId(input: string): string | null {
  const s = input.trim();
  if (/^[\w-]{11}$/.test(s)) return s;
  const m = s.match(/(?:youtube(?:-nocookie)?\.com\/(?:watch\?(?:.*&)?v=|shorts\/|embed\/|live\/|v\/)|youtu\.be\/)([\w-]{11})/);
  return m ? m[1] : null;
}

export async function listTutorials(opts: { published?: boolean } = {}) {
  if (opts.published) return memo("tutorials", () => queryTutorials(opts));
  return queryTutorials(opts);
}

async function queryTutorials(opts: { published?: boolean }) {
  const [folders, videos] = await Promise.all([
    db.select().from(tutorialFolders).orderBy(asc(tutorialFolders.sort), asc(tutorialFolders.name)),
    db
      .select()
      .from(tutorials)
      .where(opts.published ? eq(tutorials.published, true) : undefined)
      .orderBy(asc(tutorials.sort), asc(tutorials.createdAt)),
  ]);
  return { folders, videos };
}

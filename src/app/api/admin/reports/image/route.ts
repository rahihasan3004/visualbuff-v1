import { eq } from "drizzle-orm";
import { db } from "@/db";
import { reports } from "@/db/schema";
import { getCurrentUser, isAdmin } from "@/lib/auth";
import { readStored } from "@/lib/storage";

// Report screenshots are private: the stored address never reaches the browser, and only admins can read
// the bytes through this route.
export async function GET(req: Request) {
  const user = await getCurrentUser();
  if (!user) return new Response("Sign in", { status: 401 });
  if (!isAdmin(user)) return new Response("Not found", { status: 404 });

  const q = new URL(req.url).searchParams;
  const id = q.get("id") ?? "";
  const i = Number(q.get("i"));
  if (!/^[0-9a-f-]{36}$/i.test(id) || !Number.isInteger(i) || i < 0) return new Response("Not found", { status: 404 });

  const [row] = await db.select({ images: reports.images }).from(reports).where(eq(reports.id, id));
  const src = row?.images?.[i];
  if (!src) return new Response("Not found", { status: 404 });

  const bytes = src.startsWith("data:")
    ? Buffer.from(src.slice(src.indexOf(",") + 1), "base64")
    : await readStored({ url: src, data: null }).catch(() => null);
  if (!bytes) return new Response("Not found", { status: 404 });

  return new Response(new Uint8Array(bytes), {
    headers: {
      "content-type": "image/jpeg",
      "cache-control": "private, no-store",
      "x-content-type-options": "nosniff",
    },
  });
}

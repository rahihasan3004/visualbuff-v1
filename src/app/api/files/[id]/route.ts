import { eq } from "drizzle-orm";
import { db } from "@/db";
import { users } from "@/db/schema";
import { getAccess, packFilter, unlocked } from "@/lib/access";
import { getCurrentUser, isAdmin } from "@/lib/auth";
import { fileBytes, isPublicFile, moveToStorage, readFile, verifyFileLink } from "@/lib/library";
import { clientIp, overLimit } from "@/lib/rate-limit";

// Serves library files. Gallery previews of published items are public; everything else needs an
// active subscription, shown either by a signed link (made for the subscriber's AI) or by being
// signed in on the site. Files in Vercel Blob are redirected to; database-stored files are streamed.
export async function GET(req: Request, ctx: RouteContext<"/api/files/[id]">) {
  // Signed links are cheap to mint but not to serve: cap fetches per IP so they can't be used to hammer storage.
  if (await overLimit(`files:${await clientIp()}`, 600, 60)) return new Response("Too many requests", { status: 429, headers: { "retry-after": "60" } });
  const { id } = await ctx.params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return new Response("Not found", { status: 404 });
  const row = await readFile(id);
  if (!row) return new Response("Not found", { status: 404 });
  const { file, item } = row;

  const publicFile = isPublicFile(item, file.path);
  if (!publicFile) {
    const linkUser = verifyFileLink(id, new URL(req.url).searchParams);
    const [user] = linkUser ? await db.select().from(users).where(eq(users.id, linkUser)) : [await getCurrentUser()];
    const access = user && !isAdmin(user) ? await getAccess(user) : null;
    // Styles outside a limited plan's picks stay locked.
    const open = access && unlocked(user!, access);
    const picked = !open || (item.kind === "pack" ? (await packFilter(open))(item) : (open.styles?.has(item.slug) ?? true));
    const allowed = user && (isAdmin(user) || (item.published && access!.active && picked));
    if (!allowed) {
      return new Response(user ? "An active subscription is needed for this file." : "Sign in with an active subscription to get this file.", {
        status: user ? 402 : 401,
      });
    }
  }
  // Previews load dozens at a time on /fonts and /resources, so the browser keeps them.
  const cache = publicFile && item.kind === "pack" ? "public, max-age=31536000, s-maxage=31536000, immutable" : publicFile ? "public, max-age=300, s-maxage=86400" : file.path.startsWith("preview.") || file.path === "pack.zip" ? "private, max-age=86400" : "private, no-store";
  if (file.url) return new Response(null, { status: 302, headers: { location: file.url, "cache-control": cache } });

  const bytes = await fileBytes(id);
  if (!bytes) return new Response("Not found", { status: 404 });
  // Older files were kept in the database; the first request moves each one to storage and later ones are redirected.
  const moved = await moveToStorage(file, bytes);
  if (moved) return new Response(null, { status: 302, headers: { location: moved, "cache-control": cache } });
  const name = file.path.split("/").pop()!.replace(/"/g, "");
  const headers: Record<string, string> = {
    "content-type": file.contentType,
    "accept-ranges": "bytes",
    "cache-control": cache,
    "content-disposition": `inline; filename="${name}"`,
    "x-content-type-options": "nosniff",
  };
  // Videos need byte ranges to play and seek.
  const range = req.headers.get("range")?.match(/^bytes=(\d*)-(\d*)$/);
  if (range && (range[1] || range[2])) {
    const size = bytes.length;
    const start = range[1] ? Number(range[1]) : Math.max(0, size - Number(range[2]));
    const end = range[1] && range[2] ? Math.min(size - 1, Number(range[2])) : size - 1;
    if (start > end || start >= size) return new Response(null, { status: 416, headers: { "content-range": `bytes */${size}` } });
    return new Response(new Uint8Array(bytes.subarray(start, end + 1)), {
      status: 206,
      headers: { ...headers, "content-range": `bytes ${start}-${end}/${size}`, "content-length": String(end - start + 1) },
    });
  }
  return new Response(new Uint8Array(bytes), { headers: { ...headers, "content-length": String(bytes.length) } });
}

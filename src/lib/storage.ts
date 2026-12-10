import "server-only";
import { del, get, put } from "@vercel/blob";

// Library files (style previews, reference videos, resource packs) can be large, so they live in
// Vercel Blob when the project has a Blob store connected: Vercel adds BLOB_READ_WRITE_TOKEN
// automatically. Without one (local testing, or before the owner adds a store) they are kept in the
// database, which only suits small items.
export const blobEnabled = () => Boolean(process.env.BLOB_READ_WRITE_TOKEN);

const TYPES: Record<string, string> = {
  mp4: "video/mp4",
  webm: "video/webm",
  mov: "video/quicktime",
  m4v: "video/mp4",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  gif: "image/gif",
  svg: "image/svg+xml",
  json: "application/json",
  md: "text/markdown; charset=utf-8",
  txt: "text/plain; charset=utf-8",
  ttf: "font/ttf",
  otf: "font/otf",
  woff: "font/woff",
  woff2: "font/woff2",
  wav: "audio/wav",
  mp3: "audio/mpeg",
  ogg: "audio/ogg",
  m4a: "audio/mp4",
  flac: "audio/flac",
  aif: "audio/aiff",
  aiff: "audio/aiff",
  lottie: "application/zip",
  zip: "application/zip",
  // Style code (lib/*.js, tools) is for the customer's AI to download, never to run in a browser, so it is
  // served as plain text.
  js: "text/plain; charset=utf-8",
  mjs: "text/plain; charset=utf-8",
  cjs: "text/plain; charset=utf-8",
  ts: "text/plain; charset=utf-8",
  py: "text/plain; charset=utf-8",
  css: "text/plain; charset=utf-8",
  csv: "text/plain; charset=utf-8",
  yaml: "text/plain; charset=utf-8",
  yml: "text/plain; charset=utf-8",
};

export const contentTypeFor = (path: string) => TYPES[path.split(".").pop()?.toLowerCase() ?? ""] ?? "application/octet-stream";
export const knownType = (path: string) => (path.split(".").pop()?.toLowerCase() ?? "") in TYPES;

export type Stored = { url: string | null; data: string | null };

// Supabase Storage is the alternative to Blob: set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in Vercel. Files go
// into the public "library" bucket under unguessable paths (like Blob's random suffix); the browser uploads big ZIPs
// straight to it with a one-time signed link, so they never hit Vercel's 4.5 MB request limit.
const SB_BUCKET = "library";
const sbUrl = () => process.env.SUPABASE_URL?.replace(/\/+$/, "") ?? "";
export const supabaseStorageEnabled = () => Boolean(sbUrl() && process.env.SUPABASE_SERVICE_ROLE_KEY);
/** Where big uploads go from the browser: Vercel Blob, Supabase Storage, or nowhere (through the form). */
export const directUpload = (): "blob" | "supabase" | null => (blobEnabled() ? "blob" : supabaseStorageEnabled() ? "supabase" : null);
const sbHeaders = () => ({ authorization: `Bearer ${process.env.SUPABASE_SERVICE_ROLE_KEY}`, apikey: process.env.SUPABASE_SERVICE_ROLE_KEY! });
const encKey = (key: string) => key.split("/").map(encodeURIComponent).join("/");
const sbPublicPrefix = () => `${sbUrl()}/storage/v1/object/public/${SB_BUCKET}/`;
export const supabasePublicUrl = (key: string) => sbPublicPrefix() + encKey(key);
const rand = () => crypto.randomUUID().replace(/-/g, "").slice(0, 16);

async function sb(path: string, init: RequestInit) {
  // Node only says "fetch failed"; the real reason (e.g. ENOTFOUND = the address doesn't exist) is in e.cause.
  const res = await fetch(`${sbUrl()}/storage/v1/${path}`, { ...init, signal: init.signal ?? AbortSignal.timeout(10000), headers: { ...sbHeaders(), ...init.headers } }).catch((e) => {
    const cause = (e as { cause?: { code?: string; message?: string } }).cause;
    throw new Error(`Couldn't reach Supabase at "${sbUrl()}" (${cause?.code ?? cause?.message ?? (e as Error).message}). Check SUPABASE_URL in Vercel and redeploy.`);
  });
  if (!res.ok) throw new Error(`Supabase Storage ${init.method ?? "GET"} ${path.split("?")[0]} failed (${res.status}): ${(await res.text()).slice(0, 200)}`);
  return res;
}

/** Status of a cheap Storage call, for the health check (402 = Supabase quota used up). */
export async function storageStatus() {
  if (!supabaseStorageEnabled()) return 200;
  return (await fetch(`${sbUrl()}/storage/v1/bucket/${SB_BUCKET}`, { headers: sbHeaders(), signal: AbortSignal.timeout(8000) })).status;
}

export async function storeFile(path: string, body: Buffer, contentType: string): Promise<Stored> {
  if (blobEnabled()) {
    const r = await put(`library/${path}`, body, { access: "public", addRandomSuffix: true, contentType });
    return { url: r.url, data: null };
  }
  if (supabaseStorageEnabled()) {
    const dot = path.lastIndexOf(".");
    const key = `${dot > path.lastIndexOf("/") ? `${path.slice(0, dot)}-${rand()}${path.slice(dot)}` : `${path}-${rand()}`}`;
    await sb(`object/${SB_BUCKET}/${encKey(key)}`, { method: "POST", body: new Uint8Array(body), headers: { "content-type": contentType, "x-upsert": "true" } });
    return { url: supabasePublicUrl(key), data: null };
  }
  return { url: null, data: body.toString("base64") };
}

/** Private uploads (reports): no public URL, readable only by the server through readStored. */
export async function storePrivateFile(path: string, body: Buffer, contentType: string): Promise<Stored> {
  if (blobEnabled()) {
    try {
      const r = await put(`library/${path}`, body, { access: "private", addRandomSuffix: true, contentType });
      return { url: r.url, data: null };
    } catch (e) {
      // A Blob store that can't hold private objects must not turn into a public upload: fall back to the database.
      console.error("Private Blob upload failed; keeping the file in the database instead:", e);
    }
  }
  // The Supabase bucket is public, so a "private" object there would still have a public URL. Fail closed:
  // keep private uploads in the database instead (nothing can link to them).
  return { url: null, data: body.toString("base64") };
}

export async function removeStored(urls: (string | null)[]) {
  const list = urls.filter((u): u is string => Boolean(u));
  const sbKeys = supabaseStorageEnabled() ? list.filter((u) => u.startsWith(sbPublicPrefix())).map((u) => decodeURIComponent(u.slice(sbPublicPrefix().length))) : [];
  const blobs = list.filter((u) => !u.startsWith(sbPublicPrefix()));
  if (sbKeys.length)
    await sb(`object/${SB_BUCKET}`, { method: "DELETE", body: JSON.stringify({ prefixes: sbKeys }), headers: { "content-type": "application/json" } }).catch((e) =>
      console.error("Couldn't delete old library files from Supabase Storage:", e),
    );
  if (blobs.length && blobEnabled()) await del(blobs).catch((e) => console.error("Couldn't delete old library files from Blob:", e));
}

// One-time link the admin's browser PUTs a ZIP to (Supabase signed upload URL, valid 2 hours).
export async function signSupabaseUpload(fileName: string) {
  const key = `uploads/${rand()}-${fileName.replace(/[^\w.-]+/g, "-").slice(0, 80)}`;
  const res = await sb(`object/upload/sign/${SB_BUCKET}/${encKey(key)}`, { method: "POST" });
  const { url } = (await res.json()) as { url: string };
  return { key, uploadUrl: `${sbUrl()}/storage/v1${url}` };
}

// Only keys this site signed under uploads/ are read back (never arbitrary paths).
const checkUploadKey = (key: string) => {
  if (!/^uploads\/[\w.-]+$/.test(key)) throw new Error("Unexpected upload address.");
};
export async function readSupabaseUpload(key: string) {
  checkUploadKey(key);
  return Buffer.from(await (await sb(`object/${SB_BUCKET}/${encKey(key)}`, { method: "GET" })).arrayBuffer());
}
export async function deleteSupabaseUpload(key: string) {
  checkUploadKey(key);
  await sb(`object/${SB_BUCKET}`, { method: "DELETE", body: JSON.stringify({ prefixes: [key] }), headers: { "content-type": "application/json" } }).catch(() => {});
}

const isPrivateBlob = (url: string) => {
  try {
    return new URL(url).hostname.endsWith(".private.blob.vercel-storage.com");
  } catch {
    return false;
  }
};

const MAX_STORED_BYTES = 50 * 1024 * 1024;

export async function readStored(file: { url: string | null; data: string | null }): Promise<Buffer> {
  if (file.data !== null) return Buffer.from(file.data, "base64");
  if (!file.url) throw new Error("File has no content");
  // Private Blobs reject a plain fetch: read them with the store token.
  if (isPrivateBlob(file.url)) {
    const blob = await get(file.url, { access: "private", token: process.env.BLOB_READ_WRITE_TOKEN });
    if (!blob) throw new Error("Stored file is missing");
    return Buffer.from(await new Response(blob.stream).arrayBuffer());
  }
  const res = await fetch(file.url, { signal: AbortSignal.timeout(10000) });
  if (!res.ok) throw new Error(`Couldn't read ${file.url}: ${res.status}`);
  // Refuse huge files instead of buffering them into memory (a broken or hostile URL must not kill the function).
  const length = Number(res.headers.get("content-length"));
  if (Number.isFinite(length) && length > MAX_STORED_BYTES) throw new Error(`Stored file is larger than 50 MB (${length} bytes).`);
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length > MAX_STORED_BYTES) throw new Error("Stored file is larger than 50 MB.");
  return buf;
}

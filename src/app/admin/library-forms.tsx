"use client";

import { startTransition, useActionState, useState } from "react";
import { upload } from "@vercel/blob/client";
import JSZip from "jszip";
import { CopyBlock } from "@/components/copy-block";
import { BULK_ZIP_GUIDE, buildPack, scanZip, type ScannedPack, type ScanResult } from "@/lib/pack-scan";
import { finishBulkImport, saveBulkPack, signZipUpload, uploadPack, uploadShelfItem, type LibraryFormState } from "./library-actions";

function Status({ state }: { state: LibraryFormState }) {
  if (state?.error) return <p className="text-sm text-bad">{state.error}</p>;
  if (state?.ok) return <p className="text-sm text-ok">{state.ok}</p>;
  return null;
}

type Upload = "blob" | "supabase" | null;

// PUT to a signed Supabase Storage link, with progress (fetch can't report upload progress).
function putWithProgress(url: string, file: Blob, onProgress: (pct: number) => void) {
  return new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", url);
    xhr.setRequestHeader("content-type", file.type || "application/zip");
    xhr.setRequestHeader("x-upsert", "true");
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress((e.loaded / e.total) * 100);
    xhr.onload = () => (xhr.status < 300 ? resolve() : reject(new Error(`${xhr.status} ${xhr.responseText.slice(0, 200)}`)));
    xhr.onerror = () => reject(new Error("network error"));
    xhr.send(file);
  });
}

// The form is bound straight to the Server Action (useActionState returns a real action reference), so a plain HTML
// post works when JavaScript is disabled or fails. With file storage connected (Vercel Blob or Supabase Storage), the
// ZIP goes from the browser straight to it (no size limit worth worrying about) and only its address is sent to the
// server; without storage the ZIP is posted with the form itself.
function useZipUpload(action: (s: LibraryFormState, f: FormData) => Promise<LibraryFormState>, blob: Upload, maxMb: number) {
  const [state, formAction, pending] = useActionState<LibraryFormState, FormData>(action, undefined);
  const [progress, setProgress] = useState<number | null>(null);
  const [problem, setProblem] = useState<string>();

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    const form = e.currentTarget;
    const input = form.elements.namedItem("zip");
    const file = input instanceof HTMLInputElement ? input.files?.[0] : undefined;
    if (!file) return; // nothing to upload from the browser: the form posts to the Server Action as-is.
    // Vercel rejects bigger request bodies before the site sees them, which otherwise crashes the page.
    if (!blob) {
      if (file.size > maxMb * 1024 * 1024) {
        e.preventDefault();
        setProblem(`This ZIP is ${(file.size / 1024 / 1024).toFixed(1)} MB; without file storage the limit is ${maxMb} MB. Add SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in Vercel, redeploy, and upload again.`);
      }
      return;
    }
    e.preventDefault();
    setProblem(undefined);
    const formData = new FormData(form);
    try {
      setProgress(0);
      if (blob === "supabase") {
        const signed = await signZipUpload(file.name);
        if ("error" in signed) throw new Error(signed.error);
        await putWithProgress(signed.uploadUrl, file, setProgress);
        formData.delete("zip");
        formData.set("uploadKey", signed.key);
        formData.set("uploadSize", String(file.size));
      } else {
        const safe = file.name.replace(/[^\w.-]+/g, "-");
        const r = await upload(`uploads/${safe}`, file, {
          access: "public",
          handleUploadUrl: "/api/admin/upload",
          multipart: file.size > 20 * 1024 * 1024,
          onUploadProgress: (p) => setProgress(p.percentage),
        });
        formData.delete("zip");
        formData.set("blobUrl", r.url);
      }
      setProgress(null);
      startTransition(() => formAction(formData));
    } catch (err) {
      setProgress(null);
      setProblem(`Upload failed: ${err instanceof Error ? err.message : err}`);
    }
  }
  const label = progress !== null ? `Uploading ${Math.round(progress)}%…` : pending ? "Importing…" : null;
  return { state: problem ? { error: problem } : state, formAction, onSubmit, busy: pending || progress !== null, label };
}

export function StyleUploadForm({ upload, maxMb }: { upload: Upload; maxMb: number }) {
  const blob = upload;
  const { state, formAction, onSubmit, busy, label } = useZipUpload(uploadShelfItem, upload, maxMb);
  return (
    <form action={formAction} onSubmit={onSubmit} className="grid gap-4 md:grid-cols-2">
      <div className="md:col-span-2">
        <label className="label" htmlFor="zip-style">Style ZIP</label>
        <input id="zip-style" name="zip" type="file" accept=".zip" required className="input file:mr-3 file:rounded-full file:border-0 file:bg-ink-3 file:px-3 file:py-1 file:text-paper" />
        <p className="mt-1 text-xs text-faint">
          One folder, e.g. <code>editorial-explainer/</code>, containing <code>style.json</code>, <code>recipe.md</code> and{" "}
          <code>frames.jpg</code>. Optional: <code>breakdown.md</code>, <code>prompts.md</code> and other notes (shown to your
          customers&apos; AI in full, in any subfolder such as <code>techniques/</code> or <code>cases/</code>), <code>fonts/</code>,{" "}
          <code>sfx/</code>, code in <code>lib/</code> (.js, .mjs, .py; downloaded by the AI, never run on the site), a{" "}
          <code>preview.mp4</code> and a <code>cover.jpg</code>{" "}
          (16:9) for the gallery. The contact sheet is only shown to subscribers; keep it under 1.5 MB. Uploading the same folder
          name again replaces it.
          {!blob && ` Up to ${maxMb} MB without Vercel Blob.`}
        </p>
      </div>
      <div>
        <label className="label" htmlFor="slug-style">Id override (optional)</label>
        <input id="slug-style" name="slug" placeholder="from style.json or the folder name" className="input" />
      </div>
      <div>
        <label className="label" htmlFor="tags-style">Tags (comma separated, optional)</label>
        <input id="tags-style" name="tags" placeholder="from style.json when empty" className="input" />
      </div>
      <label className="flex items-center gap-2 text-sm text-muted">
        <input type="checkbox" name="publish" className="accent-[var(--color-ember)]" /> Publish now
      </label>
      <div className="flex items-center justify-end gap-4">
        <Status state={state} />
        <button className="btn-primary" disabled={busy}>{label ?? "Upload"}</button>
      </div>
    </form>
  );
}

export function PackUploadForm({ upload, maxMb, categories }: { upload: Upload; maxMb: number; categories: { value: string; label: string }[] }) {
  const blob = upload;
  const { state, formAction, onSubmit, busy, label } = useZipUpload(uploadPack, upload, maxMb);
  return (
    <form action={formAction} onSubmit={onSubmit} className="grid gap-4 md:grid-cols-2">
      <div className="md:col-span-2">
        <label className="label" htmlFor="zip-pack">Pack ZIP</label>
        <input id="zip-pack" name="zip" type="file" accept=".zip" required className="input file:mr-3 file:rounded-full file:border-0 file:bg-ink-3 file:px-3 file:py-1 file:text-paper" />
        <p className="mt-1 text-xs text-faint">
          Sound effects, fonts, textures or Lottie files, organised in folders. Customers&apos; Companion downloads each pack once.
          Upload a pack with the same name again to release a new version.{!blob && ` Up to ${maxMb} MB without Vercel Blob.`} Only
          include files you&apos;re licensed to redistribute.
        </p>
      </div>
      <div>
        <label className="label" htmlFor="pack-name">Name</label>
        <input id="pack-name" name="name" required placeholder="Essential UI sounds" className="input" />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="label" htmlFor="pack-category">Category</label>
          <select id="pack-category" name="category" className="input">
            {categories.map((c) => (
              <option key={c.value} value={c.value}>
                {c.label}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="label" htmlFor="pack-slug">Id (optional)</label>
          <input id="pack-slug" name="slug" placeholder="from the name" className="input" />
        </div>
      </div>
      <div className="md:col-span-2">
        <label className="label" htmlFor="pack-description">What&apos;s inside (your customers&apos; AI reads this)</label>
        <textarea id="pack-description" name="description" rows={2} className="input" placeholder="120 short UI sounds: clicks, ticks, pops, whooshes, risers. WAV 48 kHz." />
      </div>
      <div>
        <label className="label" htmlFor="pack-tags">Tags</label>
        <input id="pack-tags" name="tags" className="input" placeholder="ui, clicks, whooshes" />
      </div>
      <label className="flex items-center gap-2 self-end pb-2 text-sm text-muted">
        <input type="checkbox" name="publish" className="accent-[var(--color-ember)]" /> Publish now
      </label>
      <div className="flex items-center justify-end gap-4 md:col-span-2">
        <Status state={state} />
        <button className="btn-primary" disabled={busy}>{label ?? "Upload pack"}</button>
      </div>
    </form>
  );
}

// A 16:9 contact sheet of up to four images, drawn in the browser.
async function contactSheet(zip: JSZip, paths: string[]) {
  if (!paths.length) return null;
  const canvas = document.createElement("canvas");
  canvas.width = 1280;
  canvas.height = 720;
  const ctx = canvas.getContext("2d")!;
  const cols = paths.length === 1 ? 1 : 2;
  const rows = paths.length > 2 ? 2 : 1;
  const [w, h] = [1280 / cols, 720 / rows];
  for (const [i, path] of paths.entries()) {
    const img = await createImageBitmap(await zip.file(path)!.async("blob"));
    const scale = Math.max(w / img.width, h / img.height);
    const [sw, sh] = [w / scale, h / scale];
    ctx.drawImage(img, (img.width - sw) / 2, (img.height - sh) / 2, sw, sh, (i % cols) * w, Math.floor(i / cols) * h, w, h);
  }
  return new Promise<Blob | null>((done) => canvas.toBlob(done, "image/webp", 0.8));
}

async function sendToStorage(name: string, blob: Blob) {
  const signed = await signZipUpload(name);
  if ("error" in signed) throw new Error(signed.error);
  await putWithProgress(signed.uploadUrl, blob, () => {});
  return signed.key;
}

export function BulkImport({ ready, videoTypes }: { ready: boolean; videoTypes: { value: string; label: string }[] }) {
  const [zip, setZip] = useState<JSZip | null>(null);
  const [scan, setScan] = useState<ScanResult | null>(null);
  const [skip, setSkip] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState<string | null>(null);
  const [state, setState] = useState<LibraryFormState>();
  if (!ready) return <p className="text-sm text-warn">Bulk import needs Supabase Storage (SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY).</p>;

  const edit = (slug: string, change: Partial<ScannedPack>) =>
    setScan((s) => s && { ...s, packs: s.packs.map((p) => (p.slug === slug ? { ...p, ...change } : p)) });

  async function open(file: File | undefined) {
    if (!file) return;
    setBusy("Reading the ZIP…");
    setState(undefined);
    try {
      const loaded = await JSZip.loadAsync(file);
      setScan(await scanZip(loaded));
      setZip(loaded);
      setSkip(new Set());
    } catch (e) {
      setScan(null);
      setState({ error: e instanceof Error ? e.message : "That file isn't a valid ZIP." });
    }
    setBusy(null);
  }

  async function publish() {
    if (!zip || !scan) return;
    const chosen = scan.packs.filter((p) => !skip.has(p.slug));
    const missing = chosen.find((p) => !p.videoType);
    if (missing) return setState({ error: `Pick a video type for ${missing.name}.` });
    const failed: string[] = [];
    for (const [i, p] of chosen.entries()) {
      setBusy(`Importing ${i + 1} of ${chosen.length}…`);
      try {
        const bytes = await buildPack(zip, p);
        const packKey = await sendToStorage(`${p.slug}.zip`, new Blob([bytes as BlobPart], { type: "application/zip" }));
        const preview = p.previewFont ? await zip.file(p.previewFont)!.async("blob") : await contactSheet(zip, p.images);
        const previewKey = preview ? await sendToStorage(`${p.slug}-preview`, preview) : null;
        const r = await saveBulkPack({ uploadKey: packKey, size: bytes.length, previewKey, slug: p.slug, name: p.name, description: p.description, category: p.category, videoType: p.videoType, meta: p.meta });
        if (r?.error) failed.push(`${p.name}: ${r.error}`);
      } catch (e) {
        failed.push(`${p.name}: ${e instanceof Error ? e.message : e}`);
      }
    }
    await finishBulkImport();
    setBusy(null);
    setScan(null);
    setZip(null);
    setState(failed.length ? { error: `${chosen.length - failed.length} imported. Failed: ${failed.join("; ")}` } : { ok: `${chosen.length} packs published.` });
  }

  return (
    <div className="space-y-4">
      <div>
        <label className="label" htmlFor="zip-bulk">One ZIP of fonts and resources</label>
        <input id="zip-bulk" type="file" accept=".zip" disabled={!!busy} onChange={(e) => open(e.target.files?.[0])} className="input file:mr-3 file:rounded-full file:border-0 file:bg-ink-3 file:px-3 file:py-1 file:text-paper" />
        <p className="mt-1 text-xs text-faint">
          Fonts become one pack per family and need a licence file (OFL or Apache) beside them. Other files become one pack per folder.
          A folder named saas, explainer, vox or talking-head sets the video type. Nothing is published until you confirm below.
        </p>
        <details className="mt-3">
          <summary className="cursor-pointer text-sm text-muted hover:text-paper">How to make the ZIP: instructions for your AI</summary>
          <div className="mt-2"><CopyBlock wrap code={BULK_ZIP_GUIDE} /></div>
        </details>
      </div>
      {scan && (
        <>
          <ul className="divide-y divide-line text-sm">
            {scan.packs.map((p) => (
              <li key={p.slug} className="grid gap-2 py-2 md:grid-cols-[auto_1fr_11rem] md:items-center">
                <input type="checkbox" aria-label={`Import ${p.name}`} checked={!skip.has(p.slug)} onChange={() => setSkip((s) => { const n = new Set(s); if (!n.delete(p.slug)) n.add(p.slug); return n; })} className="accent-[var(--color-ember)]" />
                <div className="min-w-0">
                  <input aria-label="Pack name" value={p.name} onChange={(e) => edit(p.slug, { name: e.target.value })} className="input" />
                  <p className="mt-1 text-xs text-faint">{p.category === "fonts" ? "Font" : "Resources"} · {p.paths.length} files · {p.slug}</p>
                  {p.warning && <p className="text-xs text-warn">{p.warning}</p>}
                </div>
                <select aria-label="Video type" value={p.videoType} onChange={(e) => edit(p.slug, { videoType: e.target.value })} className="input">
                  <option value="">Pick a type</option>
                  {videoTypes.map((v) => <option key={v.value} value={v.value}>{v.label}</option>)}
                </select>
              </li>
            ))}
          </ul>
          {scan.rejected.length > 0 && (
            <div className="text-sm text-bad">
              <p>Not imported:</p>
              <ul className="mt-1 text-xs">{scan.rejected.map((r) => <li key={r.name}>{r.name}: {r.reason}</li>)}</ul>
            </div>
          )}
        </>
      )}
      <div className="flex items-center justify-end gap-4">
        <Status state={state} />
        {busy && <p className="text-sm text-muted" role="status">{busy}</p>}
        {scan && <button type="button" className="btn-primary" disabled={!!busy || scan.packs.length === skip.size} onClick={publish}>Publish {scan.packs.length - skip.size} packs</button>}
      </div>
    </div>
  );
}

export function DeleteItemButton({
  id,
  name,
  action,
  message = `Delete "${name}" and its files? Customers' AI can no longer use it.`,
}: {
  id: string;
  name: string;
  action: (form: FormData) => Promise<void>;
  message?: string;
}) {
  return (
    <form
      action={action}
      onSubmit={(e) => {
        if (!confirm(message)) e.preventDefault();
      }}
    >
      <input type="hidden" name="id" value={id} />
      <button className="btn-danger btn-sm">Delete</button>
    </form>
  );
}

"use client";

import { useActionState, useEffect, useRef, useState, type ClipboardEvent, type DragEvent } from "react";
import { useFormStatus } from "react-dom";
import { REPORT_CATEGORIES } from "./categories";
import { sendReport } from "./actions";

const MAX_IMAGES = 3;
type Shot = { file: File; url: string };

// Screenshots can be huge; a smaller JPEG keeps the whole form under Vercel's 4.5 MB request limit.
async function shrink(file: File) {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  for (const quality of [0.8, 0.6, 0.4]) {
    const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/jpeg", quality));
    if (blob && (blob.size < 1_000_000 || quality === 0.4)) return new File([blob], "screenshot.jpg", { type: "image/jpeg" });
  }
  throw new Error("Couldn't read the image");
}

function Send() {
  const { pending } = useFormStatus();
  return <button className="btn-primary" disabled={pending}>{pending ? "Sending…" : "Send report"}</button>;
}

export function ReportForm() {
  const [state, action] = useActionState(sendReport, undefined);
  const [shots, setShots] = useState<Shot[]>([]);
  const [dragging, setDragging] = useState(false);
  const [problem, setProblem] = useState("");
  const input = useRef<HTMLInputElement>(null);

  const urls = useRef<string[]>([]);
  useEffect(() => () => urls.current.forEach(URL.revokeObjectURL), []);

  async function add(files: File[]) {
    const images = files.filter((f) => f.type.startsWith("image/")).slice(0, MAX_IMAGES - shots.length);
    if (files.length && !images.length) return setProblem(shots.length >= MAX_IMAGES ? `You can attach up to ${MAX_IMAGES} images.` : "Only images can be attached.");
    try {
      const added = await Promise.all(images.map(async (f) => {
        const file = await shrink(f);
        const url = URL.createObjectURL(file);
        urls.current.push(url);
        return { file, url };
      }));
      setShots((s) => [...s, ...added].slice(0, MAX_IMAGES));
      setProblem("");
    } catch {
      setProblem("That image couldn't be read. Try a PNG or JPG.");
    }
  }

  if (state?.ok) {
    return (
      <div className="panel mt-8 sm:p-10" role="status">
        <p className="text-xl font-medium tracking-tight">Thanks, your report was sent.</p>
        <p className="mt-2 text-sm text-muted">We&apos;ll look into it and get back to you by email if we need more details.</p>
      </div>
    );
  }

  return (
    <form
      action={(form) => {
        for (const s of shots) form.append("image", s.file);
        return action(form);
      }}
      onPaste={(e: ClipboardEvent) => add([...e.clipboardData.files])}
      className="panel mt-8 space-y-5 sm:p-10"
    >
      <div>
        <label className="label" htmlFor="category">What is it about?</label>
        <select id="category" name="category" className="input">
          {REPORT_CATEGORIES.map((c) => <option key={c}>{c}</option>)}
        </select>
      </div>
      <div>
        <label className="label" htmlFor="message">What happened?</label>
        <textarea id="message" name="message" required minLength={10} maxLength={4000} rows={6} className="input" placeholder="What you did, what you expected, and what happened instead." />
      </div>
      <div>
        <p className="label">Screenshots (optional, up to {MAX_IMAGES})</p>
        <button
          type="button"
          onClick={() => input.current?.click()}
          onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e: DragEvent) => { e.preventDefault(); setDragging(false); add([...e.dataTransfer.files]); }}
          className={`w-full rounded-lg border border-dashed p-8 text-center text-sm transition-colors ${dragging ? "border-ember text-paper" : "border-line text-muted hover:text-paper"}`}
        >
          Drag images here, paste a screenshot, or click to choose
        </button>
        <input
          ref={input}
          type="file"
          accept="image/*"
          multiple
          hidden
          onChange={(e) => { add([...(e.target.files ?? [])]); e.target.value = ""; }}
        />
        {shots.length > 0 && (
          <ul className="mt-3 flex flex-wrap gap-2">
            {shots.map((s, i) => (
              <li key={s.url} className="relative">
                <img src={s.url} alt={`Screenshot ${i + 1}`} className="h-24 w-32 rounded-lg border border-line object-cover" />
                <button type="button" aria-label={`Remove screenshot ${i + 1}`} onClick={() => setShots((all) => all.filter((x) => x !== s))} className="absolute right-1 top-1 rounded bg-black/80 px-1.5 text-sm text-paper">×</button>
              </li>
            ))}
          </ul>
        )}
      </div>
      {(problem || state?.error) && <p className="text-sm text-bad" role="alert">{problem || state?.error}</p>}
      <Send />
    </form>
  );
}

"use client";
import { useEffect, useState } from "react";
import { CopyBlock } from "@/components/copy-block";

export type TasteFrame = { id: string; category: string; src: string };

// Subscribers click the frames they like; the prompt below lists them (first pick = main look) for their AI.
export function TastePicker({ slug, brand, groups }: { slug: string; brand: string; groups: { label: string; frames: TasteFrame[] }[] }) {
  const [picked, setPicked] = useState<string[]>([]);
  const [copied, setCopied] = useState(false);
  const [filter, setFilter] = useState<string | null>(null);
  const shown = filter ? groups.filter((g) => g.label === filter) : groups;
  const total = groups.reduce((n, g) => n + g.frames.length, 0);
  const flat = shown.flatMap((g) => g.frames);
  const [open, setOpen] = useState<number | null>(null);
  const current = open == null ? null : flat[open];
  useEffect(() => {
    if (open == null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(null);
      if (e.key === "ArrowRight") setOpen((i) => (i == null ? i : (i + 1) % flat.length));
      if (e.key === "ArrowLeft") setOpen((i) => (i == null ? i : (i - 1 + flat.length) % flat.length));
    };
    window.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [open, flat.length]);
  const toggle = (id: string) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id].slice(-5)));
  const prompt = picked.length
    ? `Use ${brand} to make my video in the "${slug}" style. Main look: taste frame ${picked[0]}.${picked.length > 1 ? ` Also take from: ${picked.slice(1).join(", ")}.` : ""}`
    : `Use ${brand} to make my video in the "${slug}" style.`;

  return (
    <>
      {/* Full prompt scrolls away; only a slim bar (filters + copy) stays pinned so the frames stay visible. */}
      <div className="mt-10 rounded-2xl border border-white/10 bg-white/[0.04] p-4">
        <div className="flex min-h-8 flex-wrap items-center gap-2">
          {picked.length ? (
            picked.map((id, i) => (
              <button key={id} type="button" onClick={() => toggle(id)} title="Remove"
                className="flex items-center gap-1.5 rounded-full border border-line bg-ink-2 py-1 pl-1 pr-2.5 font-mono text-[11px] text-paper hover:border-ember">
                <span className="grid h-5 w-5 place-items-center rounded-full bg-ember font-sans font-semibold text-white">{i + 1}</span>
                {id}<span className="text-faint">×</span>
              </button>
            ))
          ) : (
            <p className="text-sm text-muted">Tap <b className="text-paper">+</b> on up to 5 frames. The first is the main look.</p>
          )}
          {picked.length > 0 && (
            <button type="button" onClick={() => setPicked([])} className="btn-ghost ml-auto !px-3 !py-1 text-xs">Clear</button>
          )}
        </div>
        <div className="mt-3"><CopyBlock wrap code={prompt} /></div>
      </div>
      <div className="sticky top-16 z-20 -mx-4 mt-6 border-b border-white/[0.07] bg-black/85 px-4 py-2.5 backdrop-blur-xl sm:mx-0 sm:rounded-full sm:border sm:px-2 sm:py-2">
        <div className="flex items-center gap-2">
          <div className="flex min-w-0 flex-1 gap-1.5 overflow-x-auto pr-6 [mask-image:linear-gradient(to_right,#000_calc(100%-2.5rem),transparent)] [scrollbar-width:none]" role="tablist">
            {[{ label: null as string | null, n: total }, ...groups.map((g) => ({ label: g.label as string | null, n: g.frames.length }))].map(({ label, n }) => (
              <button key={label ?? "all"} type="button" role="tab" aria-selected={filter === label} onClick={() => setFilter(label)}
                className={`shrink-0 rounded-full px-3.5 py-1.5 text-sm font-medium transition ${filter === label ? "bg-ember text-white" : "text-paper/70 hover:bg-white/10 hover:text-paper"}`}>
                {label ?? "All"} <span className="opacity-60">{n}</span>
              </button>
            ))}
          </div>
          <button type="button" onClick={() => { navigator.clipboard.writeText(prompt); setCopied(true); setTimeout(() => setCopied(false), 1500); }}
            className="btn-primary shrink-0 !rounded-full !px-4 !py-1.5">
            {copied ? "Copied" : picked.length ? `Copy prompt · ${picked.length}` : "Copy prompt"}
          </button>
        </div>
      </div>
      {shown.map((g) => (
        <section key={g.label} className="mt-8">
          <h2 className="text-base font-medium text-paper">{g.label} <span className="text-faint">· {g.frames.length}</span></h2>
          {/* Masonry columns so every frame keeps its own ratio (no cropping). */}
          <div className="mt-4 columns-2 gap-3 sm:columns-3 lg:columns-4">
            {g.frames.map((f) => {
              const n = picked.indexOf(f.id);
              return (
                <div key={f.id} className={`group relative mb-3 break-inside-avoid overflow-hidden rounded-xl border bg-ink-3 transition ${n >= 0 ? "border-ember ring-2 ring-ember" : "border-white/[0.07] hover:border-white/25"}`}>
                  <button type="button" onClick={() => setOpen(flat.indexOf(f))} className="block w-full cursor-zoom-in outline-none focus-visible:ring-2 focus-visible:ring-ember" aria-label={`Open frame ${f.id}`}>
                    <img src={f.src} alt={`Taste frame ${f.id}`} loading="lazy" className={`w-full transition duration-500 group-hover:scale-[1.02] ${picked.length && n < 0 ? "opacity-70 group-hover:opacity-100" : ""}`} />
                  </button>
                  <span className="pointer-events-none absolute bottom-2 left-2 rounded-md bg-black/75 px-1.5 py-0.5 font-mono text-[11px] text-paper">{f.id}</span>
                  <button type="button" onClick={() => toggle(f.id)} aria-pressed={n >= 0} aria-label={n >= 0 ? `Remove ${f.id}` : `Pick ${f.id}`}
                    className={`absolute right-2 top-2 grid h-8 min-w-8 place-items-center rounded-full px-2 text-sm font-semibold shadow-lg transition ${n >= 0 ? "bg-ember text-white" : "bg-black/70 text-paper opacity-100 hover:bg-ember sm:opacity-0 sm:group-hover:opacity-100"}`}>
                    {n >= 0 ? n + 1 : "+"}
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      ))}
      {current && (
        <div role="dialog" aria-modal="true" aria-label={`Frame ${current.id}`} onClick={() => setOpen(null)}
          className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-4 bg-black/90 p-4 backdrop-blur-md sm:p-10">
          <img src={current.src} alt={`Taste frame ${current.id}`} onClick={(e) => e.stopPropagation()} className="max-h-[78vh] max-w-full rounded-xl border border-white/10 object-contain shadow-2xl" />
          <div onClick={(e) => e.stopPropagation()} className="flex items-center gap-2">
            <button type="button" onClick={() => setOpen((i) => (i! - 1 + flat.length) % flat.length)} className="btn-ghost" aria-label="Previous frame">←</button>
            <span className="min-w-16 text-center font-mono text-sm text-paper/80">{current.id}</span>
            <button type="button" onClick={() => toggle(current.id)} className={picked.includes(current.id) ? "btn-ghost" : "btn-primary"}>
              {picked.includes(current.id) ? "Remove from picks" : picked.length === 0 ? "Pick as main look" : "Pick this frame"}
            </button>
            <button type="button" onClick={() => setOpen((i) => (i! + 1) % flat.length)} className="btn-ghost" aria-label="Next frame">→</button>
          </div>
          <button type="button" onClick={() => setOpen(null)} className="absolute right-4 top-4 grid h-10 w-10 place-items-center rounded-full bg-white/10 text-xl text-paper hover:bg-white/20" aria-label="Close">×</button>
        </div>
      )}
    </>
  );
}

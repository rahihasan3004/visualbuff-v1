"use client";

import { useState, type ReactNode } from "react";

// A small walkthrough: numbered steps on the left (tabs on phones), the screenshot for the chosen step beside them.
export function StepGallery({ steps }: { steps: { img: string; alt: string; text: ReactNode }[] }) {
  const [at, setAt] = useState(0);
  const step = steps[at];
  return (
    <div className="grid gap-4 md:grid-cols-[minmax(0,15rem)_1fr]">
      <ol className="flex gap-1.5 overflow-x-auto md:flex-col md:overflow-visible">
        {steps.map((s, i) => (
          <li key={s.img} className="shrink-0 md:shrink">
            <button
              type="button"
              onClick={() => setAt(i)}
              aria-current={i === at ? "step" : undefined}
              className={`flex w-full items-start gap-3 rounded-xl border px-3 py-2.5 text-left text-sm transition-colors ${
                i === at ? "border-ember/50 bg-ember/10 text-paper" : "border-line text-muted hover:bg-white/[0.04] hover:text-paper"
              }`}
            >
              <span className={`grid h-6 w-6 shrink-0 place-items-center rounded-full text-xs font-semibold ${i === at ? "bg-ember text-white" : "bg-white/10"}`}>
                {i + 1}
              </span>
              <span className="hidden md:block">{s.text}</span>
            </button>
          </li>
        ))}
      </ol>
      <figure>
        <div className="grid aspect-[16/10] place-items-center overflow-hidden rounded-xl border border-line bg-black p-3">
          <img src={step.img} alt={step.alt} className="max-h-full max-w-full rounded-lg object-contain" />
        </div>
        <figcaption className="mt-3 flex items-center justify-between gap-4 text-sm text-muted">
          <span>
            <span className="text-paper">Step {at + 1}.</span> {step.text}
          </span>
          <span className="flex shrink-0 gap-1.5">
            <button type="button" className="btn-ghost btn-sm" disabled={at === 0} onClick={() => setAt(at - 1)} aria-label="Previous step">←</button>
            <button type="button" className="btn-ghost btn-sm" disabled={at === steps.length - 1} onClick={() => setAt(at + 1)} aria-label="Next step">→</button>
          </span>
        </figcaption>
      </figure>
    </div>
  );
}

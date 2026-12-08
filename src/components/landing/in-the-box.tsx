import type { ReactNode } from "react";
import { SectionHead } from "./section-head";
import { stagger } from "./motion";

// Widget cards in the style of the owner's "Parsing / Planning / Reasoning" reference: one rich gradient per card,
// real content inside (a scene plan, a caption, style names, a voice track). Built in code, no generated images.
const scenes = [
  { name: "Hook", t: "0:00" },
  { name: "Product reveal", t: "0:04" },
  { name: "Proof in numbers", t: "0:12" },
  { name: "Call to action", t: "0:24" },
];
const styles = [
  { name: "SaaS Launch", c: ["#ffffff", "#6b5cff", "#0b0b10"] },
  { name: "Vox Explainer", c: ["#f5e663", "#d8262c", "#f2efe6"] },
  { name: "Talking Head", c: ["#ff5a36", "#ffd8c2", "#111"] },
  { name: "Kinetic Edit", c: ["#c9f23a", "#ff3d7f", "#000"] },
];
// Fixed bar heights so server and browser draw the same track.
const wave = Array.from({ length: 40 }, (_, i) => 20 + Math.round(Math.abs(Math.sin(i * 1.3) * Math.cos(i * 0.41)) * 80));

function Card({ i, glow, className = "", children }: { i: number; glow: string; className?: string; children: ReactNode }) {
  return (
    <div
      className={`reveal relative isolate overflow-hidden rounded-[1.75rem] border border-white/10 p-7 shadow-[inset_0_1px_0_rgb(255_255_255/0.12)] ${className}`}
      style={{ ...stagger(i), background: `radial-gradient(90% 80% at 50% 110%, ${glow}, transparent 70%), radial-gradient(60% 60% at 50% 0%, ${glow}55, transparent 70%), #0a0a0d` }}
    >
      {children}
    </div>
  );
}

export function InTheBox({ counts }: { counts: { value: number; title: string }[] }) {
  return (
    <section className="mx-auto max-w-6xl px-4 py-24 sm:px-6">
      <SectionHead title="What's in the box" />

      <div className="mt-12 grid gap-3 lg:grid-cols-3">
        {/* The Director plans the video before anything is made: show its plan. */}
        <Card i={0} glow="#6d4bff" className="grid gap-8 sm:grid-cols-2 lg:col-span-3">
          <div className="flex flex-col justify-between gap-6">
            <h3 className="text-[clamp(2.25rem,4vw,3.5rem)] font-semibold leading-[0.92] tracking-[-0.045em]">The Director skill</h3>
            <p className="max-w-xs text-sm leading-relaxed text-white/60">Plans every scene, then animates, voices and renders the video.</p>
          </div>
          <div className="rounded-2xl bg-black/35 p-5 backdrop-blur-sm">
            <ul className="space-y-3">
              {scenes.map((s) => (
                <li key={s.name} className="flex items-baseline justify-between text-[15px]">
                  <span className="text-white/90">{s.name}</span>
                  <span className="text-[#b9a8ff]">{s.t}</span>
                </li>
              ))}
            </ul>
            <div className="relative mt-6 h-2.5 rounded-full bg-white/10">
              <span className="absolute inset-y-0 left-0 w-[62%] rounded-full bg-gradient-to-r from-[#6d4bff] to-[#d6ccff]" />
              <span className="absolute top-1/2 left-[62%] h-5 w-5 -translate-x-1/2 -translate-y-1/2 rounded-full border border-white/60 bg-white/90 shadow-[0_0_0_4px_rgb(255_255_255/0.15)]" />
            </div>
          </div>
        </Card>

        <Card i={1} glow="#e0312b" className="flex min-h-[19rem] flex-col">
          <div className="flex flex-1 flex-col items-center justify-center text-center">
            <p className="text-sm text-white/70">this is the</p>
            <p className="text-[clamp(3rem,6vw,4.25rem)] font-black leading-none tracking-[-0.04em] text-white">SECRET</p>
          </div>
          <h3 className="text-lg font-semibold">Animated captions</h3>
          <p className="mt-1 text-sm text-white/60">Words that move with the voice.</p>
        </Card>

        <Card i={2} glow="#5f8f1f" className="flex min-h-[19rem] flex-col">
          <ul className="flex-1 space-y-3">
            {styles.map((s) => (
              <li key={s.name} className="flex items-center justify-between text-[15px] text-[#e4f7b0]">
                {s.name}
                <span className="flex -space-x-1">
                  {s.c.map((c) => <span key={c} className="h-3.5 w-3.5 rounded-full ring-1 ring-black/30" style={{ background: c }} />)}
                </span>
              </li>
            ))}
          </ul>
          <h3 className="mt-6 text-lg font-semibold">Style library</h3>
          <p className="mt-1 text-sm text-white/60">Pick a look. Your AI matches it.</p>
        </Card>

        <Card i={3} glow="#4d5bff" className="flex min-h-[19rem] flex-col">
          <div className="flex flex-1 flex-col justify-center gap-4">
            <div aria-hidden className="flex h-16 items-center gap-[3px]">
              {wave.map((h, n) => (
                <span key={n} className={`w-full rounded-full ${n < 17 ? "bg-white" : "bg-white/25"}`} style={{ height: `${h}%` }} />
              ))}
            </div>
            <p className="flex justify-between text-sm text-[#c4caff]"><span>Voice-over</span><span>0:07 / 0:30</span></p>
          </div>
          <h3 className="mt-6 text-lg font-semibold">Voice-over</h3>
          <p className="mt-1 text-sm text-white/60">Your ElevenLabs voices, in sync.</p>
        </Card>
      </div>

      {/* Library counts, live from the database. Effects (the biggest draw) in the accent. */}
      <div className="reveal mt-3 grid grid-cols-2 gap-px overflow-hidden rounded-[1.75rem] border border-white/10 bg-white/10 sm:grid-cols-3 lg:grid-cols-6">
        {counts.map((n, i) => (
          <div key={n.title} className="bg-black p-6">
            <p className={`text-[clamp(2.5rem,4vw,3.5rem)] font-semibold leading-none tracking-[-0.05em] ${i === counts.length - 1 ? "text-ember" : "silver-num"}`}>{n.value}</p>
            <p className="mt-2 text-sm text-muted">{n.title}</p>
          </div>
        ))}
      </div>
    </section>
  );
}

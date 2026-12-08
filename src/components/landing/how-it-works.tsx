import Link from "next/link";
import { stagger } from "./motion";
import { Scene } from "./scene";

const steps = [
  { t: "Connect your AI", d: (name: string) => `Add ${name} to Claude, Codex or Cursor. Two minutes, once.` },
  { t: "Pick a look", d: () => "Choose a style, tap the frames you love, copy one prompt." },
  { t: "Get your video", d: () => "Your AI writes, animates, adds sound and renders it on your computer." },
];

export function HowItWorks({ name }: { name: string }) {
  return (
    <Scene img="/landing/scene-field.webp" position="70% 50%" className="py-28 sm:py-36">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="reveal max-w-xl">
          <h2 className="text-[clamp(2.5rem,5.5vw,4.75rem)] font-semibold leading-[0.92] tracking-[-0.05em]">
            You direct.<br /><span className="text-paper/55">Your AI makes it.</span>
          </h2>
        </div>
        <ol className="mt-16 grid max-w-3xl gap-px overflow-hidden rounded-2xl border border-white/10 bg-white/10 sm:grid-cols-3">
          {steps.map((s, i) => (
            <li key={s.t} className="reveal bg-black/70 p-6 backdrop-blur-md" style={stagger(i)}>
              <span className="font-mono text-xs text-ember">0{i + 1}</span>
              <h3 className="mt-6 text-lg font-semibold">{s.t}</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-muted">{s.d(name)}</p>
            </li>
          ))}
        </ol>
        <Link href="/docs" className="btn-primary mt-8">Connect your AI <span aria-hidden>→</span></Link>
      </div>
    </Scene>
  );
}

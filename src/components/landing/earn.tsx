import Link from "next/link";
import { stagger } from "./motion";
import { Scene } from "./scene";

export function Earn({ name }: { name: string }) {
  const steps = [
    { t: "Get a plan", d: `Any subscriber can promote ${name}.` },
    { t: "Get your link", d: "Join the affiliate program on Whop and copy your link." },
    { t: "Get paid monthly", d: "30% of every payment, renewals included, straight to your Whop wallet." },
  ];
  return (
    <Scene img="/landing/scene-bloom.webp" position="80% 50%" className="scroll-mt-20 py-28 sm:py-36">
      <div id="earn" className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="reveal max-w-xl">
          <h2 className="text-[clamp(2.5rem,5.5vw,4.75rem)] font-semibold leading-[0.92] tracking-[-0.05em]">
            Share it.<br />Earn <span className="text-ember">30%</span>.<br /><span className="text-paper/55">Every month.</span>
          </h2>
        </div>
        <ol className="mt-14 grid max-w-3xl gap-px overflow-hidden rounded-2xl border border-white/10 bg-white/10 sm:grid-cols-3">
          {steps.map((s, i) => (
            <li key={s.t} className="reveal bg-black/70 p-6 backdrop-blur-md" style={stagger(i)}>
              <span className="font-mono text-xs text-ember">0{i + 1}</span>
              <h3 className="mt-6 text-lg font-semibold">{s.t}</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-muted">{s.d}</p>
            </li>
          ))}
        </ol>
        <Link href="/pricing" className="btn-primary mt-8">Start earning <span aria-hidden>→</span></Link>
      </div>
    </Scene>
  );
}

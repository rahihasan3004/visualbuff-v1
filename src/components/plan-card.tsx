import type { ReactNode } from "react";
import type { LibrarySummary } from "@/lib/access";
import type { Plan } from "@/db/schema";

const parts = (cents: number, currency: string) => {
  const p = new Intl.NumberFormat("en-US", { style: "currency", currency: currency.toUpperCase() }).formatToParts(cents / 100);
  return { symbol: p.find((x) => x.type === "currency")?.value ?? "", amount: p.filter((x) => x.type !== "currency").map((x) => x.value).join("") };
};

// One plan: header with price and action, then the feature list on an inset panel. The featured plan
// (the multi-month deal) gets the brightest gradient and a white "Most popular" badge, and its price is shown per month.
// Each card gets its own gradient wash at the top (in plan order); the featured deal gets the brightest one.
const TONES = [
  "from-[#3b4cca] via-[#27306e]",
  "from-[#7c4dff] via-[#3f2a86]",
  "from-[#c026d3] via-[#6d28d9]",
];

export function PlanCard({ plan, save, library, tone = 0, children }: { plan: Plan; save: { pct: number; full: number } | null; library: LibrarySummary; tone?: number; children: ReactNode }) {
  const featured = Boolean(save);
  const months = plan.intervalMonths;
  const price = parts(Math.round(plan.priceCents / months), plan.currency);
  // The one line that tells the plans apart at a glance: how much of the library you get.
  const limited = plan.styleLimit != null || plan.effectLimit != null;
  const scope = [
    [plan.styleLimit ?? "All", limited ? `of ${library.styles} styles` : "styles"],
    [plan.effectLimit ?? "All", limited ? `of ${library.effects} effects` : "effects"],
    [limited ? library.starterFonts : "All", limited ? `of ${library.fonts} fonts` : "fonts"],
    [limited ? library.starterResources : "All", limited ? `of ${library.resources} resource packs` : "resource packs"],
  ] as const;
  const total = (cents: number) => `${parts(cents, plan.currency).symbol}${parts(cents, plan.currency).amount}`;
  return (
    <div
      className={`plan-card relative flex flex-col overflow-hidden rounded-[1.75rem] border bg-ink-2 p-2 ${
        featured ? "z-10 border-[#e879f9]/50 shadow-[0_0_0_1px_rgb(232_121_249/0.3),0_40px_140px_-30px_#c026d3] md:scale-[1.04]" : "border-white/10 opacity-90 hover:opacity-100"
      }`}
    >
      <span aria-hidden className={`pointer-events-none absolute inset-x-0 top-0 h-80 bg-gradient-to-b ${featured ? TONES[2] : TONES[tone === 0 ? 0 : 1]} to-transparent opacity-90`} />
      <span aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/60 to-transparent" />
      {featured && (
        <div className="relative -mx-2 -mt-2 mb-1 bg-gradient-to-r from-[#f0abfc] via-white to-[#c4b5ff] py-1.5 text-center text-xs font-bold uppercase tracking-[0.2em] text-black">
          Best value
        </div>
      )}
      <div className="relative px-5 pb-6 pt-5">
        <div className="flex items-center justify-between gap-3">
          <h3 className="text-3xl font-semibold tracking-tight">{plan.name}</h3>
          {save && <span className="whitespace-nowrap rounded-full bg-white px-2.5 py-1 text-xs font-semibold text-black">Save {save.pct}%</span>}
        </div>
        {plan.description && <p className="mt-1 text-sm text-paper/75">{plan.description}</p>}
        <p className="mt-7 flex items-start gap-1">
          <span className="mt-1.5 text-sm text-muted">{price.symbol}</span>
          <span className={`${featured ? "text-7xl" : "text-5xl"} font-semibold leading-none tracking-[-0.05em]`}>{price.amount}</span>
          <span className="self-end text-sm text-muted">/month</span>
        </p>
        {save ? (
          <div className="mt-3 min-h-14">
            <p className="text-sm text-muted">
              <s className="text-base text-paper/70 decoration-ember decoration-2">{total(save.full)}</s>{" "}
              <span className="text-base font-semibold text-paper">{total(plan.priceCents)}</span>{" "}
              <span className="whitespace-nowrap rounded-md bg-ember px-2 py-0.5 text-sm font-semibold text-white">for {months} months</span>
            </p>
            <p className="mt-1.5 text-sm font-semibold text-ember">You save {total(save.full - plan.priceCents)}</p>
          </div>
        ) : (
          <p className="mt-3 min-h-14 text-sm text-muted">Billed monthly. Cancel any time.</p>
        )}
        <div
          className={`mt-5 rounded-xl border px-3 py-2.5 text-sm font-medium ${
            featured ? "border-white/20 bg-black/30 text-paper" : limited ? "border-white/10 bg-black/30 text-muted" : "border-white/10 bg-black/30 text-paper"
          }`}
        >
          <dl className="grid grid-cols-2 gap-x-3 gap-y-2">
            {scope.map(([n, label]) => (
              <div key={label}>
                <dt className="text-lg leading-tight text-paper">{n}</dt>
                <dd className={`text-xs font-normal ${featured ? "text-paper/80" : "text-muted"}`}>{label}</dd>
              </div>
            ))}
          </dl>
          <p className={`mt-2.5 text-xs font-normal ${featured ? "text-paper/80" : "text-muted"}`}>
            {limited ? "You choose your styles and effects" : "Everything, plus every new one we add"}
          </p>
        </div>
        <div className="mt-5">{children}</div>
      </div>
      <ul className="relative flex-1 space-y-3 rounded-[1.25rem] bg-white/[0.04] p-5 text-sm">
        {plan.features.map((f) => (
          <li key={f} className="flex items-center gap-2.5">
            <svg viewBox="0 0 16 16" aria-hidden className={`h-4 w-4 shrink-0 ${featured ? "text-ember" : "text-muted"}`}>
              <path d="M3.5 8.5l3 3 6-7" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            {f}
          </li>
        ))}
      </ul>
    </div>
  );
}

// Button look for a card's action, matching the card it sits on.
export const planButton = (featured: boolean) =>
  `btn w-full font-semibold ${featured ? "bg-white text-black hover:bg-white/90" : "bg-white/90 text-black hover:bg-white"}`;

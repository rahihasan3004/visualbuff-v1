"use client";
import { useState } from "react";

// Filters the effect cards in the browser (instant, no server round trip). Cards carry data-cat.
export function EffectFilter({ tabs, initial }: { tabs: { id: string; label: string; count: number }[]; initial?: string }) {
  const [cat, setCat] = useState(tabs.some((t) => t.id === initial) ? initial! : "");
  const pick = (id: string) => { // only known ids reach the <style> selector
    setCat(id);
    history.replaceState(null, "", id ? `/effects?cat=${id}` : "/effects");
  };
  return (
    <>
      {cat && <style>{`[data-cat]:not([data-cat="${cat}"]){display:none}`}</style>}
      <nav aria-label="Effect categories" className="sticky top-20 z-20 mt-10 rounded-2xl border border-white/10 bg-ink-2/80 p-1.5 shadow-[0_12px_40px_-12px_rgba(0,0,0,.8)] backdrop-blur-xl">
        <div className="flex gap-1 overflow-x-auto [scrollbar-width:none] sm:flex-wrap [&::-webkit-scrollbar]:hidden">
          {tabs.map((t) => {
            const on = t.id === cat;
            return (
              <button key={t.id || "all"} type="button" onClick={() => pick(t.id)} aria-pressed={on}
                className={`flex shrink-0 items-center gap-2 rounded-xl px-3.5 py-2 text-sm font-medium transition-all duration-200 outline-none focus-visible:ring-2 focus-visible:ring-ember focus-visible:ring-offset-2 focus-visible:ring-offset-ink ${on ? "bg-ember text-white shadow-[0_4px_16px_-4px_var(--color-ember)]" : "text-white/65 hover:bg-white/[0.06] hover:text-white"}`}>
                {t.label}
                <span className={`min-w-5 rounded-md px-1.5 py-px text-center text-[11px] tabular-nums ${on ? "bg-white/20 text-white" : "bg-white/[0.06] text-white/50"}`}>{t.count}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </>
  );
}

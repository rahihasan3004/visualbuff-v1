"use client";

import Link from "next/link";
import { useState } from "react";

type Option = { slug: string; name: string; image?: string };

// The limited plan's checkout: pick tiles up to each limit, and the button unlocks once both are full.
// The checkout action checks the counts again on the server.
export function PickForm({
  action,
  planId,
  planName,
  lists,
}: {
  action: (form: FormData) => Promise<void>;
  planId: string;
  planName: string;
  lists: { name: string; limit: number; options: Option[] }[];
}) {
  const [picked, setPicked] = useState<Record<string, string[]>>({});
  const needs = lists.map((l) => ({ ...l, need: Math.min(l.limit, l.options.length), got: picked[l.name] ?? [] }));
  const ready = needs.every((l) => l.got.length === l.need);
  return (
    <form action={action}>
      <input type="hidden" name="planId" value={planId} />
      {needs.map((l) => (
        <fieldset key={l.name} className="mt-12">
          <legend className="flex w-full items-baseline justify-between gap-4">
            <span className="text-xl font-medium tracking-tight">
              Pick {l.need} {l.name}
            </span>
            <span className={`text-sm ${l.got.length === l.need ? "text-ember" : "text-muted"}`}>
              {l.got.length} / {l.need}
            </span>
          </legend>
          <div className="mt-5 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {l.options.map((o) => {
              const on = l.got.includes(o.slug);
              const full = !on && l.got.length >= l.need;
              return (
                <label
                  key={o.slug}
                  className={`group relative flex cursor-pointer flex-col overflow-hidden rounded-xl border transition ${
                    on ? "border-ember bg-ember/10" : "border-line bg-ink-2 hover:bg-ink-3"
                  } ${full ? "cursor-not-allowed opacity-40" : ""} has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ember`}
                >
                  <input
                    type="checkbox"
                    name={l.name}
                    value={o.slug}
                    checked={on}
                    disabled={full}
                    onChange={() => setPicked({ ...picked, [l.name]: on ? l.got.filter((s) => s !== o.slug) : [...l.got, o.slug] })}
                    className="sr-only"
                  />
                  {o.image && <img src={o.image} alt="" loading="lazy" className="aspect-video w-full object-cover" />}
                  <span className="flex items-center gap-2.5 p-3 text-sm">
                    <span
                      aria-hidden
                      className={`grid h-4 w-4 shrink-0 place-items-center rounded border ${on ? "border-ember bg-ember text-white" : "border-white/30"}`}
                    >
                      {on && (
                        <svg viewBox="0 0 16 16" className="h-3 w-3">
                          <path d="M3.5 8.5l3 3 6-7" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
                        </svg>
                      )}
                    </span>
                    {o.name}
                  </span>
                </label>
              );
            })}
          </div>
        </fieldset>
      ))}
      <div className="sticky bottom-4 z-10 mt-12 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-line bg-ink-2/95 p-4 backdrop-blur">
        <p className="text-sm text-muted">
          {needs.map((l) => `${l.got.length}/${l.need} ${l.name}`).join(" · ")}
          <span className="mt-1 block text-xs text-faint">
            By subscribing you agree to the <Link href="/terms" className="underline">terms and licence</Link>. Picks are locked once you subscribe.
          </span>
        </p>
        <button className="btn bg-ember text-white hover:bg-white disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-ember" disabled={!ready}>
          Continue to checkout · {planName}
        </button>
      </div>
    </form>
  );
}

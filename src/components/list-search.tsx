"use client";

import { useEffect, useRef, useState } from "react";

// Search box for a server-rendered admin list: shows only the [data-search] rows matching every word,
// and hides section headings left with nothing under them.
export function ListSearch({ placeholder, quick = [], children }: { placeholder: string; quick?: { label: string; word: string }[]; children: React.ReactNode }) {
  const [query, setQuery] = useState("");
  const [shown, setShown] = useState<{ on: number; all: number } | null>(null);
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const rows = [...list.current!.querySelectorAll<HTMLElement>("[data-search]")];
    const words = query.toLowerCase().split(/\s+/).filter(Boolean);
    for (const r of rows) r.hidden = !words.every((w) => r.dataset.search!.toLowerCase().includes(w));
    for (const s of list.current!.querySelectorAll<HTMLElement>("[data-search-group]")) s.hidden = !s.querySelector("[data-search]:not([hidden])");
    const timer = setTimeout(() => setShown({ on: rows.filter((r) => !r.hidden).length, all: rows.length }));
    return () => clearTimeout(timer);
  }, [query]);
  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <input type="search" aria-label={placeholder} value={query} onChange={(e) => setQuery(e.target.value)} placeholder={placeholder} className="input min-w-0 flex-1" />
        {quick.map((q) => (
          <button key={q.word} type="button" onClick={() => setQuery(query === q.word ? "" : q.word)} className={`pill ${query === q.word ? "border-paper text-paper" : "border-line text-muted hover:text-paper"}`}>
            {q.label}
          </button>
        ))}
        {shown && <span className="text-xs text-faint" role="status">{shown.on} of {shown.all}</span>}
      </div>
      <div ref={list} className="space-y-2">{children}</div>
    </>
  );
}

"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

const KEY = "tutorial-nudge-seen";

// Home page card that slides in once per visitor; closing it or clicking through keeps it away.
export function TutorialNudge({ youtubeId }: { youtubeId: string }) {
  const [show, setShow] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => {
      try {
        if (localStorage.getItem(KEY)) return;
      } catch {}
      setShow(true);
    }, 3000);
    return () => clearTimeout(t);
  }, []);
  if (!show) return null;
  const close = () => {
    setShow(false);
    try {
      localStorage.setItem(KEY, "1");
    } catch {}
  };
  return (
    <aside aria-label="Tutorials" className="tutorial-nudge fixed inset-x-4 bottom-4 z-50 overflow-hidden rounded-2xl border border-white/15 bg-[#17171b] shadow-2xl sm:left-auto sm:w-96 xl:right-6 xl:bottom-6 xl:w-80">
      <button onClick={close} aria-label="Close" className="absolute right-1.5 top-1.5 z-10 flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg bg-black/60 leading-none text-paper transition-colors hover:bg-black">
        ✕
      </button>
      <Link href="/tutorials" onClick={close} className="group flex items-center gap-3 p-2 pr-11 xl:block xl:p-0">
        <span className="relative block aspect-video w-28 shrink-0 overflow-hidden rounded-lg bg-ink-3 xl:w-full xl:rounded-none">
          <img src={`https://i.ytimg.com/vi/${youtubeId}/hqdefault.jpg`} alt="" className="h-full w-full object-cover opacity-90 transition group-hover:opacity-100" />
          <span className="absolute inset-0 grid place-items-center">
            <span className="grid h-9 w-9 place-items-center rounded-full bg-black/70 backdrop-blur transition group-hover:scale-105 group-hover:bg-ember xl:h-12 xl:w-12">
              <svg viewBox="0 0 16 16" aria-hidden className="ml-0.5 h-4 w-4 text-white">
                <path d="M4 2.5v11l9-5.5z" fill="currentColor" />
              </svg>
            </span>
          </span>
        </span>
        <span className="block min-w-0 xl:p-4">
          <span className="block font-medium text-paper">Not sure where to start?</span>
          <span className="mt-0.5 block text-sm leading-snug text-muted">Watch how to make your first video.</span>
          <span className="mt-2 hidden text-sm font-medium text-ember xl:block">Watch tutorials →</span>
        </span>
      </Link>
    </aside>
  );
}

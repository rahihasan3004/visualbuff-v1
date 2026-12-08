"use client";

import { useEffect, useState } from "react";

const LINK = /(https:\/\/[^\s]+)/;
const linkClass = "font-medium text-ember underline underline-offset-2 hover:text-paper";

// Stays hidden until the browser has checked whether this visitor already closed it.
export function AnnouncementBar({ id, message, url }: { id: string; message: string; url: string | null }) {
  const [hidden, setHidden] = useState(true);
  const key = `announcement-${id}`;
  useEffect(() => {
    const t = setTimeout(() => {
      try {
        setHidden(Boolean(localStorage.getItem(key)));
      } catch {
        setHidden(false);
      }
    });
    return () => clearTimeout(t);
  }, [key]);
  if (hidden) return null;
  const close = () => {
    setHidden(true);
    try {
      localStorage.setItem(key, "1");
    } catch {}
  };
  return (
    <div role="status" className="relative z-40 flex items-center gap-3 border-b border-white/15 bg-[#17171b] py-2.5 pl-4 pr-2 font-sans text-sm leading-snug tracking-tight text-paper sm:pl-12">
      <p className="min-w-0 flex-1 text-center [overflow-wrap:anywhere]">
        {message.split(LINK).map((part, i) =>
          i % 2 ? (
            <a key={i} href={part} target="_blank" rel="noopener noreferrer" className={linkClass}>{part}</a>
          ) : (
            part
          ),
        )}
        {url && (
          <a href={url} className={`ml-2 ${linkClass}`}>
            Learn more
          </a>
        )}
      </p>
      <button onClick={close} aria-label="Close announcement" className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-lg text-lg leading-none text-muted transition-colors hover:bg-white/10 hover:text-paper">
        ✕
      </button>
    </div>
  );
}

"use client";

import { useState } from "react";

// Shows YouTube's thumbnail and only loads the player when clicked, so a page of videos stays fast.
export function YouTubeCard({ id, title }: { id: string; title: string }) {
  const [playing, setPlaying] = useState(false);
  return (
    <article className="panel !p-0 overflow-hidden">
      <div className="relative aspect-video bg-ink-3">
        {playing ? (
          <iframe
            src={`https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0`}
            title={title}
            allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
            allowFullScreen
            className="absolute inset-0 h-full w-full"
          />
        ) : (
          <button type="button" onClick={() => setPlaying(true)} className="group absolute inset-0" aria-label={`Play ${title}`}>
            <img src={`https://i.ytimg.com/vi/${id}/hqdefault.jpg`} alt="" loading="lazy" className="h-full w-full object-cover opacity-90 transition group-hover:opacity-100" />
            <span className="absolute inset-0 grid place-items-center">
              <span className="grid h-14 w-14 place-items-center rounded-full bg-black/70 backdrop-blur transition group-hover:scale-105 group-hover:bg-ember">
                <svg viewBox="0 0 16 16" aria-hidden className="ml-0.5 h-5 w-5 text-white">
                  <path d="M4 2.5v11l9-5.5z" fill="currentColor" />
                </svg>
              </span>
            </span>
          </button>
        )}
      </div>
      <h3 className="p-4 text-sm font-medium leading-snug">{title}</h3>
    </article>
  );
}

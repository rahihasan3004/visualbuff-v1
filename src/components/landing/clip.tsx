"use client";

import { useEffect, useRef } from "react";

// A real showcase clip that only downloads and plays while it is on screen; the poster shows until then.
export function Clip({ name, className = "" }: { name: string; className?: string }) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const v = ref.current;
    if (!v || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const io = new IntersectionObserver(([e]) => (e.isIntersecting ? v.play().catch(() => {}) : v.pause()), { rootMargin: "200px" });
    io.observe(v);
    return () => io.disconnect();
  }, []);
  return (
    <video
      ref={ref}
      src={`/showcase/${name}.mp4`}
      poster={`/types/${name}.webp`}
      muted
      loop
      playsInline
      preload="none"
      aria-hidden
      className={`h-full w-full object-cover ${className}`}
    />
  );
}

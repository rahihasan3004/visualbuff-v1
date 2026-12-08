"use client";

import { useRef, type ReactNode } from "react";

/** Follows the cursor with a springy, liquid lag: shifts and tilts toward it, then settles back on leave. */
export function HeroCard({ className, children }: { className?: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const state = useRef({ x: 0, y: 0, h: 0, tx: 0, ty: 0, th: 0, raf: 0 });

  const tick = () => {
    const s = state.current;
    s.x += (s.tx - s.x) * 0.1;
    s.y += (s.ty - s.y) * 0.1;
    s.h += (s.th - s.h) * 0.1;
    ref.current!.style.transform = `perspective(700px) translate(${s.x * 22}px, ${s.y * 22 - s.h * 10}px) rotateY(${s.x * 22}deg) rotateX(${-s.y * 22}deg) scale(${1 + s.h * 0.07})`;
    const settled = Math.abs(s.tx - s.x) + Math.abs(s.ty - s.y) + Math.abs(s.th - s.h) < 0.001;
    s.raf = settled ? 0 : requestAnimationFrame(tick);
  };
  const kick = () => {
    if (!state.current.raf) state.current.raf = requestAnimationFrame(tick);
  };

  return (
    <div
      ref={ref}
      className={className}
      onPointerMove={(e) => {
        const r = e.currentTarget.getBoundingClientRect();
        Object.assign(state.current, { tx: (e.clientX - r.left) / r.width - 0.5, ty: (e.clientY - r.top) / r.height - 0.5, th: 1 });
        kick();
      }}
      onPointerLeave={() => {
        Object.assign(state.current, { tx: 0, ty: 0, th: 0 });
        kick();
      }}
    >
      {children}
    </div>
  );
}

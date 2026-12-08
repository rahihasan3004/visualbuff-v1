import type { ReactNode } from "react";

// Full-bleed section with an AI-made photo behind the content. The photo fades into black on every edge, so
// sections flow into each other with no hard borders; a faint grid and crosshairs add the editorial layer.
export function Scene({ img, children, position = "center", className = "" }: { img: string; children: ReactNode; position?: string; className?: string }) {
  return (
    <section className={`relative isolate overflow-hidden ${className}`}>
      <img src={img} alt="" loading="lazy" aria-hidden className="absolute inset-0 -z-20 h-full w-full object-cover brightness-[1.35] saturate-[1.15]" style={{ objectPosition: position }} />
      <div aria-hidden className="scene-fade absolute inset-0 -z-10" />
      <div aria-hidden className="scene-grid absolute inset-0 -z-10" />
      {children}
    </section>
  );
}

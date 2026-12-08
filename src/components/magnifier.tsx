"use client";
import { useRef } from "react";

const ZOOM = 1.6;
const SIZE = 240; // lens diameter in px

// Preview image with a round magnifying lens that follows the mouse (eased, so it glides).
export function Magnifier({ src, alt, className }: { src: string; alt: string; className?: string }) {
  const box = useRef<HTMLDivElement>(null);
  const lens = useRef<HTMLDivElement>(null);
  const zoomed = useRef<HTMLImageElement>(null);
  const pos = useRef({ x: 0, y: 0, tx: 0, ty: 0, raf: 0, on: false });

  const tick = () => {
    const p = pos.current, el = lens.current, b = box.current, z = zoomed.current;
    if (!el || !b || !z) return;
    p.x += (p.tx - p.x) * 0.2;
    p.y += (p.ty - p.y) * 0.2;
    el.style.transform = `translate(${p.x - SIZE / 2}px, ${p.y - SIZE / 2}px)`;
    // A real <img> inside the lens: CSS background on this element painted nothing in Chromium.
    z.style.width = `${b.clientWidth * ZOOM}px`;
    z.style.height = `${b.clientHeight * ZOOM}px`;
    z.style.transform = `translate(${SIZE / 2 - p.x * ZOOM}px, ${SIZE / 2 - p.y * ZOOM}px)`;
    // Keep gliding while the pointer is over the image (a stopped loop used to leave the lens stuck).
    p.raf = p.on || Math.abs(p.tx - p.x) + Math.abs(p.ty - p.y) > 0.3 ? requestAnimationFrame(tick) : 0;
  };

  const move = (e: React.PointerEvent) => {
    if (e.pointerType !== "mouse") return; // touch keeps the plain image
    const r = box.current!.getBoundingClientRect();
    const p = pos.current;
    p.tx = e.clientX - r.left;
    p.ty = e.clientY - r.top;
    if (e.type === "pointerenter") { p.x = p.tx; p.y = p.ty; }
    p.on = true;
    if (!p.raf) p.raf = requestAnimationFrame(tick);
  };

  return (
    <div ref={box} onPointerEnter={move} onPointerMove={move} onPointerLeave={() => { pos.current.on = false; }} className={`group/mag relative cursor-none overflow-hidden ${className ?? ""}`}>
      <img src={src} alt={alt} className="block h-full w-full object-cover" />
      <div
        ref={lens}
        aria-hidden
        style={{ width: SIZE, height: SIZE }}
        className="pointer-events-none absolute left-0 top-0 scale-50 rounded-full opacity-0 ring-[6px] ring-white/15 shadow-[inset_0_1px_1px_rgba(255,255,255,.5),inset_0_-8px_16px_rgba(255,255,255,.08),0_12px_40px_rgba(0,0,0,.55)] overflow-hidden bg-ink transition-[opacity,scale] duration-300 ease-out group-hover/mag:scale-100 group-hover/mag:opacity-100"
      >
        <img ref={zoomed} src={src} alt="" className="absolute left-0 top-0 max-w-none object-cover" />
      </div>
    </div>
  );
}

"use client";

import { useEffect, useRef } from "react";

// Faint → bright. Dots for the haze, crosses and sparkles where the field is strongest.
const GLYPHS = ["·", "·", "∙", "•", "+", "×", "◆", "✦"];
const CELL = 11;
const BRUSH = 90; // px radius the cursor clears

/**
 * A live ASCII field: glyphs on a grid, shaded by slow overlapping waves and cut by a drifting, wavy edge
 * (the land in a night map). The cursor parts the glyphs. Reduced motion draws a single still frame.
 */
export function AsciiField({ className }: { className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current!;
    const ctx = canvas.getContext("2d")!;
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    let w = 0;
    let h = 0;
    let raf = 0;
    let mouse: { x: number; y: number } | null = null;

    const layout = () => {
      w = canvas.clientWidth;
      h = canvas.clientHeight;
      const dpr = devicePixelRatio || 1;
      canvas.width = w * dpr;
      canvas.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.font = `${CELL - 1}px ui-monospace, SFMono-Regular, Menlo, monospace`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
    };

    const draw = (ms: number) => {
      const t = ms / 1000;
      ctx.clearRect(0, 0, w, h);
      const cols = Math.ceil(w / CELL);
      const rows = Math.ceil(h / CELL);
      for (let r = 0; r < rows; r++) {
        const y = r * CELL + CELL / 2;
        const ny = y / h;
        // The edge of the field: a wavy line that drifts left and right over time.
        const edge = 0.32 + 0.14 * Math.sin(ny * 5.5 + t * 0.35) + 0.07 * Math.sin(ny * 13 - t * 0.6);
        for (let c = 0; c < cols; c++) {
          const x = c * CELL + CELL / 2;
          const nx = x / w;
          const inside = (nx - edge) * 7; // >0 inside the field, fading over the edge
          if (inside < -0.4) continue;
          let v =
            0.5 +
            0.22 * Math.sin(nx * 9 + ny * 4 + t * 0.7) +
            0.18 * Math.sin(nx * 3.1 - ny * 11 - t * 0.45) +
            0.12 * Math.sin((nx + ny) * 23 + t * 1.3);
          v *= Math.min(1, Math.max(0, inside + 0.4));
          if (mouse) {
            const d = Math.hypot(x - mouse.x, y - mouse.y);
            if (d < BRUSH) v *= d / BRUSH;
          }
          if (v < 0.12) continue;
          const g = GLYPHS[Math.min(GLYPHS.length - 1, Math.floor(v * GLYPHS.length))];
          ctx.fillStyle = `rgba(236,233,226,${Math.min(1, 0.15 + v * 0.95).toFixed(2)})`;
          ctx.fillText(g, x, y);
        }
      }
      if (!still) raf = requestAnimationFrame(draw);
    };

    const onMove = (e: PointerEvent) => {
      const b = canvas.getBoundingClientRect();
      mouse = { x: e.clientX - b.left, y: e.clientY - b.top };
    };
    const onLeave = () => (mouse = null);
    const ro = new ResizeObserver(() => {
      layout();
      if (still) draw(0);
    });
    ro.observe(canvas);
    canvas.addEventListener("pointermove", onMove);
    canvas.addEventListener("pointerleave", onLeave);
    layout();
    raf = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      canvas.removeEventListener("pointermove", onMove);
      canvas.removeEventListener("pointerleave", onLeave);
    };
  }, []);

  return <canvas ref={ref} aria-hidden className={className} />;
}

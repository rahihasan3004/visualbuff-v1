"use client";

import { useEffect, useRef } from "react";

// Dense → blank; on the black hero, light skin becomes dense grey characters and shadows fall away.
const RAMP = "@%#*+=-:. ";
const CELL_W = 5;
const CELL_H = 8;
const BRUSH = 60; // px radius of the cursor brush that pushes characters around

/** The hero face drawn as flickering ASCII; the cursor stirs the characters like a brush in liquid. */
export function AsciiHead({ src, className, style }: { src: string; className?: string; style?: React.CSSProperties }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current!;
    const ctx = canvas.getContext("2d")!;
    const img = new Image();
    img.src = src;
    let raf = 0;
    let mouse: { x: number; y: number } | null = null;
    let off: { x: Float32Array; y: Float32Array } | null = null;
    let grid: { cols: number; rows: number; lum: Float32Array; alpha: Uint8Array } | null = null;
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;

    const layout = () => {
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      const dpr = devicePixelRatio || 1;
      canvas.width = w * dpr;
      canvas.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const cols = Math.ceil(w / CELL_W);
      const rows = Math.ceil(h / CELL_H);
      const small = document.createElement("canvas");
      small.width = cols;
      small.height = rows;
      const octx = small.getContext("2d")!;
      octx.drawImage(img, 0, 0, cols, rows);
      const d = octx.getImageData(0, 0, cols, rows).data;
      const lum = new Float32Array(cols * rows);
      const alpha = new Uint8Array(cols * rows);
      for (let i = 0; i < cols * rows; i++) {
        lum[i] = (0.3 * d[i * 4] + 0.59 * d[i * 4 + 1] + 0.11 * d[i * 4 + 2]) / 255;
        alpha[i] = d[i * 4 + 3];
      }
      grid = { cols, rows, lum, alpha };
      off = { x: new Float32Array(cols * rows), y: new Float32Array(cols * rows) };
    };

    const draw = (t: number) => {
      if (!grid) return;
      const { cols, rows, lum, alpha } = grid;
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      ctx.clearRect(0, 0, w, h);
      ctx.font = `${CELL_H + 1}px ui-monospace, monospace`;
      ctx.textBaseline = "top";
      const s = t / 1000;
      ctx.fillStyle = "#000";
      for (let i = 0; i < cols * rows; i++) if (alpha[i] >= 128) ctx.fillRect((i % cols) * CELL_W, Math.floor(i / cols) * CELL_H, CELL_W, CELL_H);
      ctx.fillStyle = "#d1d1d1";
      for (let y = 0; y < rows; y++) {
        for (let x = 0; x < cols; x++) {
          const i = y * cols + x;
          if (alpha[i] < 128) continue;
          // Pushed characters drift back to their place.
          off!.x[i] *= 0.9;
          off!.y[i] *= 0.9;
          const wave = still ? 0 : Math.sin(x * 0.18 + y * 0.12 - s * 2.2) * 0.12 + (Math.random() < 0.02 ? 0.2 : 0);
          const v = Math.min(1, Math.max(0, 1 - 0.75 * lum[i] * lum[i] + wave)); // squared: only the brightest skin gets dense characters
          const ch = RAMP[Math.round(v * (RAMP.length - 1))];
          if (ch === " ") continue;
          ctx.fillText(ch, x * CELL_W + off!.x[i], y * CELL_H + off!.y[i]);
        }
      }
    };

    let visible = true;
    const io = new IntersectionObserver(([e]) => (visible = e.isIntersecting));
    io.observe(canvas);
    const loop = (t: number) => {
      if (visible) draw(t);
      raf = requestAnimationFrame(loop);
    };

    const onMove = (e: PointerEvent) => {
      const r = canvas.getBoundingClientRect();
      const m = { x: e.clientX - r.left, y: e.clientY - r.top };
      if (mouse && grid && off) {
        const vx = m.x - mouse.x;
        const vy = m.y - mouse.y;
        for (let i = 0; i < grid.cols * grid.rows; i++) {
          const dx = (i % grid.cols) * CELL_W - m.x;
          const dy = Math.floor(i / grid.cols) * CELL_H - m.y;
          const d = Math.hypot(dx, dy);
          if (d > BRUSH) continue;
          const f = 1 - d / BRUSH;
          // Drag along the stroke and push outward a little, like a brush through liquid.
          off.x[i] += (vx * 0.6 + (dx / (d || 1)) * 4) * f;
          off.y[i] += (vy * 0.6 + (dy / (d || 1)) * 4) * f;
        }
      }
      mouse = m;
      if (still) draw(0);
    };
    const onLeave = () => {
      mouse = null;
      if (still) draw(0);
    };

    img.onload = () => {
      layout();
      if (still) draw(0);
      else raf = requestAnimationFrame(loop);
    };
    const ro = new ResizeObserver(() => img.complete && (layout(), draw(performance.now())));
    ro.observe(canvas);
    canvas.addEventListener("pointermove", onMove);
    canvas.addEventListener("pointerleave", onLeave);
    return () => {
      img.onload = null;
      cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
      canvas.removeEventListener("pointermove", onMove);
      canvas.removeEventListener("pointerleave", onLeave);
    };
  }, [src]);

  return <canvas ref={ref} aria-hidden className={className} style={style} />;
}

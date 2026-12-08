"use client";

import { useEffect, useRef, useState, useSyncExternalStore, type PointerEvent as ReactPointerEvent } from "react";

const STEP = 20; // degrees between cards; 360 / STEP cards close the ring
const SLOTS = 360 / STEP;
const SPIN = 4; // degrees per second when idle
const SCROLL = 0.06; // degrees per scrolled pixel
const VISIBLE = 78; // cards further round than this are behind the viewer: hide and pause them

const media = (q: string) => ({
  subscribe: (cb: () => void) => {
    const m = matchMedia(q);
    m.addEventListener("change", cb);
    return () => m.removeEventListener("change", cb);
  },
  get: () => matchMedia(q).matches,
});
const narrowQ = media("(max-width: 639px)");
const calmQ = media("(prefers-reduced-motion: reduce)");
// Showcase clips live in Cloudflare R2 (free egress), not on Vercel. Override with NEXT_PUBLIC_SHOWCASE_CLIPS_URL.
const CLIPS = process.env.NEXT_PUBLIC_SHOWCASE_CLIPS_URL ?? "https://visualbuff.akkharlabs.com/showcase";

/**
 * Showcase clips on the inside of a cylinder (CSS 3D): the front card faces the viewer and the outer
 * ones curve towards the edges. Spins slowly, follows scroll, and can be dragged. Phones get a swipe row.
 * Hovering a clip plays its sound; browsers only allow sound after the first click or tap on the page,
 * so until then the hovered clip shows a "click for sound" hint.
 */
export function ShowcaseRing({ clips }: { clips: string[] }) {
  const narrow = useSyncExternalStore(narrowQ.subscribe, narrowQ.get, () => false);
  const calm = useSyncExternalStore(calmQ.subscribe, calmQ.get, () => false);
  const stage = useRef<HTMLDivElement>(null);
  const ring = useRef<HTMLDivElement>(null);
  const slots = Array.from({ length: SLOTS }, (_, i) => clips[i % clips.length]);
  const [hint, setHint] = useState<number | null>(null);
  const hovering = useRef(false);

  const sound = (i: number) => ({
    onPointerEnter: (e: ReactPointerEvent<HTMLVideoElement>) => {
      if (!navigator.userActivation?.hasBeenActive) return setHint(i);
      e.currentTarget.muted = false;
    },
    onPointerLeave: (e: ReactPointerEvent<HTMLVideoElement>) => {
      e.currentTarget.muted = true;
      setHint(null);
    },
    onClick: (e: React.MouseEvent<HTMLVideoElement>) => {
      setHint(null);
      e.currentTarget.muted = false;
      e.currentTarget.play().catch(() => {});
    },
  });

  // Phones: play only the clip swiped into view; the rest download nothing until they are seen.
  const row = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!narrow || !row.current) return;
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          const v = e.target as HTMLVideoElement;
          if (e.isIntersecting) v.play().catch(() => {});
          else v.pause();
        }
      },
      { threshold: 0.6 },
    );
    for (const v of row.current.querySelectorAll("video")) io.observe(v);
    return () => io.disconnect();
  }, [narrow]);

  useEffect(() => {
    const el = stage.current;
    const wheel = ring.current;
    if (narrow || !el || !wheel) return;
    const cards = [...wheel.children] as HTMLElement[];
    let spin = 0;
    let drag = 0;
    let onScreen = false;
    let last = performance.now();
    let frame = 0;

    const draw = (now: number) => {
      frame = requestAnimationFrame(draw);
      const dt = Math.min(now - last, 100) / 1000;
      last = now;
      if (!onScreen) return;
      if (!calm && !hovering.current) spin += SPIN * dt;
      const rot = spin + drag + (calm ? 0 : scrollY * SCROLL);
      cards.forEach((card, i) => {
        const a = ((((i * STEP - rot) % 360) + 540) % 360) - 180;
        const show = Math.abs(a) < VISIBLE;
        // Each card sits on the cylinder wall; the cylinder's axis is --r in front of the front card.
        if (show) card.style.transform = `translateZ(var(--r)) rotateY(${a}deg) translateZ(calc(var(--r) * -1))`;
        if (show === (card.dataset.show === "1")) return;
        card.dataset.show = show ? "1" : "0";
        card.style.display = show ? "" : "none";
        const v = card.querySelector("video")!;
        if (show) v.play().catch(() => {});
        else v.pause();
      });
    };
    frame = requestAnimationFrame(draw);

    const io = new IntersectionObserver(([e]) => {
      onScreen = e.isIntersecting;
      if (onScreen) return;
      // Off screen: hide and pause everything; the next frame on screen shows the right cards again.
      for (const c of cards) {
        c.dataset.show = "0";
        c.style.display = "none";
        c.querySelector("video")!.pause();
      }
    });
    io.observe(el);

    // Drag with mouse or finger; vertical swipes still scroll the page (touch-action: pan-y).
    let from: number | null = null;
    const down = (e: PointerEvent) => (from = e.clientX);
    const move = (e: PointerEvent) => {
      if (from === null) return;
      drag += (e.clientX - from) * 0.12;
      from = e.clientX;
    };
    const up = () => (from = null);
    el.addEventListener("pointerdown", down);
    addEventListener("pointermove", move);
    addEventListener("pointerup", up);
    addEventListener("pointercancel", up);
    return () => {
      cancelAnimationFrame(frame);
      io.disconnect();
      el.removeEventListener("pointerdown", down);
      removeEventListener("pointermove", move);
      removeEventListener("pointerup", up);
      removeEventListener("pointercancel", up);
    };
  }, [narrow, calm]);

  if (narrow)
    return (
      <div ref={row} className="mt-10 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-4 [scrollbar-width:none]">
        {clips.map((c, i) => (
          <video
            key={c}
            {...sound(i)}
            src={`${CLIPS}/${c}.mp4`}
            muted
            loop
            playsInline
            preload="none"
            className="aspect-[9/14] w-[62vw] shrink-0 snap-center rounded-2xl border border-line object-cover"
          />
        ))}
      </div>
    );

  return (
    <div
      ref={stage}
      className="ring-stage relative mt-6 cursor-grab touch-pan-y select-none active:cursor-grabbing"
      onPointerEnter={() => (hovering.current = true)}
      onPointerLeave={() => (hovering.current = false)}
    >
      <div aria-hidden className="ring-glow pointer-events-none absolute inset-x-0 bottom-0 mx-auto h-1/2 w-[60%]" />
      <div ref={ring} className="ring-wheel pointer-events-none absolute inset-0 m-auto">
        {slots.map((c, i) => (
          <div
            key={i}
            className="group pointer-events-auto absolute inset-0 overflow-hidden rounded-2xl border border-white/10 bg-ink-2 transition-[border-color] duration-500 hover:border-ember/70"
            style={{ display: "none" }}
          >
            <video
              src={`${CLIPS}/${c}.mp4`}
              muted
              loop
              playsInline
              preload="none"
              className="h-full w-full object-cover transition-transform duration-700 ease-out group-hover:scale-105"
              {...sound(i)}
            />
            {hint === i && (
              <span className="pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2 rounded-full bg-black/75 px-3 py-1 text-xs whitespace-nowrap text-white">
                Click for sound
              </span>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

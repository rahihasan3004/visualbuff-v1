"use client";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";

// Inner pages get the landing's photo + grid at the top, fading into black. The landing has its own scenes; admin stays plain.
export function PageBackdrop() {
  const path = usePathname();
  // Every new page opens at the top. Next keeps the old scroll position when the page's first element is
  // fixed or already "visible" (our footer-height pages), which landed people on the footer.
  // Skipped on first load and on Back/Forward, where the browser restores the old position itself.
  const first = useRef(true);
  const back = useRef(false);
  useEffect(() => {
    const onPop = () => (back.current = true);
    addEventListener("popstate", onPop);
    return () => removeEventListener("popstate", onPop);
  }, []);
  useEffect(() => {
    if (first.current || back.current) {
      first.current = back.current = false;
      return;
    }
    if (!location.hash) window.scrollTo({ top: 0, behavior: "instant" });
  }, [path]);
  if (path === "/" || path === "/pricing" || path.startsWith("/admin")) return null;
  return (
    <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[34rem] overflow-hidden">
      {/* A rich accent gradient from the top right (no photo: inner pages show their own pictures) under the editorial grid. */}
      <div className="absolute inset-0 bg-[radial-gradient(70%_80%_at_95%_0%,color-mix(in_oklab,var(--color-ember)_38%,transparent),transparent_70%)] [mask-image:linear-gradient(to_bottom,#000_30%,transparent)]" />
      <div className="scene-grid absolute inset-0 [mask-image:linear-gradient(to_bottom,#000,transparent)]" />
    </div>
  );
}

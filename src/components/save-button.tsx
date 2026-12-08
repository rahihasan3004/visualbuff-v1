"use client";

import { useEffect, useRef, useState } from "react";
import { useFormStatus } from "react-dom";

// A form's save button that says what happened: Saving…, then Saved. A failed save goes to the error page instead.
export function SaveButton({ children = "Save", className = "btn-ghost" }: { children?: string; className?: string }) {
  const { pending } = useFormStatus();
  const wasPending = useRef(false);
  const [saved, setSaved] = useState(false);
  useEffect(() => {
    if (pending) wasPending.current = true;
    if (pending || !wasPending.current) return;
    wasPending.current = false;
    const show = setTimeout(() => setSaved(true));
    const hide = setTimeout(() => setSaved(false), 2500);
    return () => {
      clearTimeout(show);
      clearTimeout(hide);
    };
  }, [pending]);
  return (
    <button className={className} disabled={pending} aria-live="polite">
      {pending ? "Saving…" : saved ? "Saved ✓" : children}
    </button>
  );
}

import Link from "next/link";
import type { ReactNode } from "react";

// A few library cards for visitors without a plan, fading into an unlock panel.
export function LockedPreview({ total, what, signedIn, children }: { total: number; what: string; signedIn: boolean; children: ReactNode }) {
  return (
    <div className="relative mt-12">
      <div aria-hidden className="pointer-events-none max-h-[34rem] select-none overflow-hidden [mask-image:linear-gradient(to_bottom,#000_35%,transparent)]">
        {children}
      </div>
      <div className="relative -mt-40 flex flex-col items-center rounded-2xl border border-line bg-ink-2/90 px-6 py-10 text-center backdrop-blur-md">
        <span className="grid h-12 w-12 place-items-center rounded-full border border-ember/40 bg-ember/10 text-ember">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-5 w-5" aria-hidden>
            <rect x="4" y="11" width="16" height="10" rx="2" />
            <path d="M8 11V7a4 4 0 0 1 8 0v4" />
          </svg>
        </span>
        <p className="mt-4 text-xl font-medium tracking-tight">Unlock all {total} {what}</p>
        <p className="mt-2 max-w-sm text-sm text-muted">See the rest and use them in your motion design with Claude.</p>
        <Link href={signedIn ? "/pricing" : "/signup?next=/pricing"} className="btn-primary mt-6">Unlock now</Link>
      </div>
    </div>
  );
}

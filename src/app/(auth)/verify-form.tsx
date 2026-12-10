"use client";

import { useActionState } from "react";
import Link from "next/link";
import { verifyEmail, type AuthState } from "./actions";

export function VerifyForm({ email }: { email: string }) {
  const [state, action, pending] = useActionState<AuthState, FormData>(verifyEmail, undefined);

  return (
    <div className="w-full max-w-sm">
      <h1 className="text-4xl font-medium tracking-tight">Check your email</h1>
      <p className="mt-3 text-sm text-muted">
        {email ? (
          <>
            We sent a 6-digit code to <span className="text-paper">{email}</span>. It works for 15 minutes.
          </>
        ) : (
          "We sent a 6-digit code to your email. It works for 15 minutes."
        )}
      </p>

      <form action={action} className="mt-8 space-y-4">
        <div>
          <label className="label" htmlFor="code">Code</label>
          <input
            id="code"
            name="code"
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="[0-9]{6}"
            maxLength={6}
            required
            autoFocus
            className="input tracking-[0.4em]"
          />
        </div>
        {state?.error && <p className="rounded-lg border border-bad/40 bg-bad/10 px-3 py-2 text-sm text-bad">{state.error}</p>}
        <button className="btn-primary w-full" disabled={pending}>
          {pending ? "One moment…" : "Verify email"}
        </button>
      </form>

      <p className="mt-6 text-center text-sm text-muted">
        Wrong email? <Link href="/signup" className="text-paper underline">Start again</Link>
      </p>
    </div>
  );
}

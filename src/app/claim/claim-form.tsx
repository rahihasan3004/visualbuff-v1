"use client";

import { useActionState } from "react";
import { claimPurchase, type ClaimState } from "./actions";

export function ClaimForm({ token, email }: { token: string; email: string }) {
  const [state, action, pending] = useActionState<ClaimState, FormData>(claimPurchase, undefined);

  return (
    <div className="w-full max-w-sm">
      <h1 className="text-4xl font-medium tracking-tight">Activate your plan</h1>
      <p className="mt-3 text-sm text-muted">
        Your payment worked. Create a password for <span className="text-paper">{email}</span> and your plan turns on.
      </p>

      <form action={action} className="mt-8 space-y-4">
        <input type="hidden" name="token" value={token} />
        <div>
          <label className="label" htmlFor="name">Name</label>
          <input id="name" name="name" className="input" autoComplete="name" />
        </div>
        <div>
          <label className="label" htmlFor="password">Password</label>
          <input
            id="password"
            name="password"
            type="password"
            required
            minLength={8}
            className="input"
            autoComplete="new-password"
            autoFocus
          />
        </div>
        {state?.error && <p className="rounded-lg border border-bad/40 bg-bad/10 px-3 py-2 text-sm text-bad">{state.error}</p>}
        <button className="btn-primary w-full" disabled={pending}>
          {pending ? "One moment…" : "Activate my plan"}
        </button>
      </form>

      <p className="mt-6 text-center text-sm text-muted">
        By activating you agree to the <a href="/terms" className="text-paper underline">terms and engine licence</a>.
      </p>
    </div>
  );
}

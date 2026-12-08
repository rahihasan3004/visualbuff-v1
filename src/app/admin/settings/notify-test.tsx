"use client";

import { useActionState } from "react";
import { sendTestAlert } from "./actions";

export function NotifyTest() {
  const [state, action, pending] = useActionState(sendTestAlert, undefined);
  return (
    <form action={action} className="flex flex-wrap items-center gap-3">
      <button className="btn-ghost" disabled={pending}>{pending ? "Sending…" : "Send a test alert"}</button>
      {state?.ok && <p className="text-sm text-ok" role="status">{state.ok}</p>}
      {state?.error && <p className="text-sm text-bad" role="alert">{state.error}</p>}
    </form>
  );
}

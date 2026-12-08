"use client";

import { useActionState, useState } from "react";
import { emailCard } from "@/lib/email-shell";
import { sendBroadcast } from "./actions";

export function BroadcastForm({ site, support }: { site: string; support: string }) {
  const [state, action, pending] = useActionState(sendBroadcast, undefined);
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const preview = emailCard({ site, support, heading: subject || "Your subject", body: body || "Your message appears here.", footer: "Kit adds the unsubscribe link when it sends." });
  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <form action={action} className="space-y-4">
        <div>
          <label className="label" htmlFor="b-subject">Subject</label>
          <input id="b-subject" name="subject" required maxLength={150} value={subject} onChange={(e) => setSubject(e.target.value)} className="input" />
        </div>
        <div>
          <label className="label" htmlFor="b-body">Message</label>
          <textarea id="b-body" name="body" required rows={9} value={body} onChange={(e) => setBody(e.target.value)} className="input" />
        </div>
        <label className="flex items-center gap-2 text-sm text-muted">
          <input type="checkbox" name="confirm" required className="accent-[var(--color-ember)]" /> Yes, send this to everyone who opted in. It can&apos;t be undone.
        </label>
        <button className="btn-primary" disabled={pending}>{pending ? "Sending…" : "Send update"}</button>
        {state?.ok && <p className="text-sm text-ok" role="status">{state.ok}</p>}
        {state?.error && <p className="text-sm text-bad" role="alert">{state.error}</p>}
      </form>
      <iframe title="Update preview" sandbox="" srcDoc={`<body style="margin:0;padding:16px;background:#000">${preview}</body>`} className="h-[34rem] w-full rounded-lg border border-line bg-black" />
    </div>
  );
}

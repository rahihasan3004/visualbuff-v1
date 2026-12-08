"use client";

import { useActionState } from "react";
import { saveElevenLabsKey, type VoiceState } from "./voice-actions";

export function VoiceForm() {
  const [state, action, pending] = useActionState<VoiceState, FormData>(saveElevenLabsKey, undefined);
  return (
    <div>
      <form action={action} className="flex flex-col gap-2 sm:flex-row">
        <input
          type="password"
          name="key"
          placeholder="Paste your ElevenLabs API key"
          className="input"
          autoComplete="off"
          maxLength={200}
        />
        <button className="btn-primary shrink-0" disabled={pending}>
          {pending ? "Checking…" : "Save key"}
        </button>
      </form>
      {state?.error && <p className="mt-3 text-sm text-bad">{state.error}</p>}
      {state?.ok && <p className="mt-3 text-sm text-ok">Key saved. Your AI can now make voice-overs.</p>}
    </div>
  );
}

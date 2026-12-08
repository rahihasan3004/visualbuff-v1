"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth";
import { overLimit } from "@/lib/rate-limit";
import { listVoices, saveVoiceSettings } from "@/lib/voice";

export type VoiceState = { ok?: boolean; error?: string } | undefined;

// The key is checked with ElevenLabs before saving, and saveVoiceSettings encrypts it at rest.
export async function saveElevenLabsKey(_: VoiceState, form: FormData): Promise<VoiceState> {
  const user = await requireUser("/dashboard");
  const key = String(form.get("key") ?? "").trim();
  if (key.length < 20 || key.length > 200) return { error: "That doesn't look like an ElevenLabs API key." };
  if (await overLimit(`voice-key:${user.id}`, 10, 3600)) return { error: "Too many attempts. Try again in an hour." };
  try {
    await listVoices(key);
  } catch (e) {
    return { error: e instanceof Error ? e.message : "ElevenLabs didn't accept this API key." };
  }
  await saveVoiceSettings(user.id, "elevenlabs", key);
  revalidatePath("/dashboard");
  return { ok: true };
}

export async function clearElevenLabsKey() {
  const user = await requireUser("/dashboard");
  await saveVoiceSettings(user.id, "elevenlabs", null);
  revalidatePath("/dashboard");
}

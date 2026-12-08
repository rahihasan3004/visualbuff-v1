"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth";
import { getSettings, saveSection } from "@/lib/settings";
import { connectStripe } from "@/lib/stripe-admin";
import { baseUrl } from "@/lib/config";
import { notify } from "@/lib/notify";
import { connectWhop } from "@/lib/whop";

export type ActionState = { ok?: string; error?: string } | undefined;

const done = (ok: string): ActionState => {
  revalidatePath("/", "layout");
  return { ok };
};

const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();

export async function sendTestAlert(): Promise<ActionState> {
  await requireAdmin();
  const sent = await notify("MotionSmith test alert", "Your alerts work.");
  return sent ? { ok: `Sent to ${sent} channel${sent > 1 ? "s" : ""}.` } : { error: "Nothing was sent. Check the keys in Vercel and redeploy." };
}

export async function saveBrand(_: ActionState, form: FormData): Promise<ActionState> {
  await requireAdmin();
  const current = (await getSettings()).brand;
  const name = str(form, "name").slice(0, 60);
  if (!name) return { error: "The site needs a name." };
  const accent = str(form, "accent");
  if (!/^#[0-9a-fA-F]{6}$/.test(accent)) return { error: "Accent colour must look like #ff6a2b." };
  const pkg = str(form, "companionPackage");
  if (!/^(@[a-z0-9-~][a-z0-9-._~]*\/)?[a-z0-9-~][a-z0-9-._~]*$/.test(pkg)) return { error: "Companion package must be a valid npm package name." };
  const email = str(form, "supportEmail");
  if (email && !z.string().email().safeParse(email).success) return { error: "Support email isn't valid." };
  const affiliateUrl = str(form, "affiliateUrl");
  if (affiliateUrl && !/^https:\/\/\S+$/.test(affiliateUrl)) return { error: "The affiliate sign-up link must start with https://." };

  let logo = current.logo;
  const file = form.get("logo");
  if (form.get("removeLogo") === "on") logo = null;
  else if (file instanceof File && file.size > 0) {
    if (file.size > 200_000) return { error: "Logo must be under 200 KB." };
    if (!["image/png", "image/svg+xml", "image/jpeg", "image/webp"].includes(file.type)) return { error: "Logo must be PNG, SVG, JPG or WebP." };
    logo = `data:${file.type};base64,${Buffer.from(await file.arrayBuffer()).toString("base64")}`;
  }
  await saveSection("brand", { name, tagline: str(form, "tagline").slice(0, 120), accent, supportEmail: email, logo, companionPackage: pkg, affiliateUrl });
  return done("Brand saved.");
}

export async function saveStripe(_: ActionState, form: FormData): Promise<ActionState> {
  await requireAdmin();
  const current = (await getSettings()).stripe;
  const key = str(form, "secretKey");
  const whsec = str(form, "webhookSecret");
  if (whsec && !whsec.startsWith("whsec_")) return { error: "The webhook signing secret starts with whsec_." };
  if (whsec) await saveSection("stripe", { ...current, webhookSecret: whsec });
  if (!key) return whsec ? done("Webhook secret saved.") : { error: "Paste your Stripe secret key (sk_live_… or sk_test_…)." };
  if (!/^(sk|rk)_(live|test)_/.test(key)) return { error: "That doesn't look like a Stripe secret key. It starts with sk_live_ or sk_test_." };
  const r = await connectStripe(key);
  if (!r.ok) return { error: r.error };
  return done(r.summary);
}

export async function disconnectStripe(): Promise<void> {
  await requireAdmin();
  await saveSection("stripe", { secretKey: "", webhookSecret: "", webhookEndpointId: "", accountKey: "" });
  revalidatePath("/", "layout");
}

export async function saveWhop(_: ActionState, form: FormData): Promise<ActionState> {
  await requireAdmin();
  const key = str(form, "apiKey");
  const secret = str(form, "webhookSecret");
  if (!key && !(await getSettings()).whop.apiKey) return { error: "Paste your Whop API key." };
  if (secret && !secret.startsWith("ws_")) return { error: "The Whop webhook secret starts with ws_." };
  try {
    const r = await connectWhop(key, baseUrl(), secret);
    return done(`Connected to ${r.account}.${r.webhook ? " Webhook ready." : ` No webhook yet: create it in Whop → Developer → Webhooks and paste its secret here.${r.note ? ` (${r.note})` : ""}`}`);
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Whop rejected the key." };
  }
}

export async function saveGoogle(_: ActionState, form: FormData): Promise<ActionState> {
  await requireAdmin();
  const current = (await getSettings()).google;
  const clientId = str(form, "clientId");
  const clientSecret = str(form, "clientSecret");
  if (form.get("disable") === "on") {
    await saveSection("google", { clientId: "", clientSecret: "" });
    return done("Google sign-in turned off.");
  }
  if (clientId && !clientId.endsWith(".apps.googleusercontent.com")) return { error: "The client ID ends with .apps.googleusercontent.com." };
  await saveSection("google", { clientId: clientId || current.clientId, clientSecret: clientSecret || current.clientSecret });
  return done("Google sign-in saved.");
}

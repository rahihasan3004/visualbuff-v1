import "server-only";
import { baseUrl } from "./config";
import { renderEmail, type EmailKey, type EmailVars } from "./email-templates";
import { getSettings } from "./settings";

// One switch for every outbound message: Resend email, Kit and Telegram alerts.
// Off unless ENABLE_EMAILS=true. Keep it false until Resend is funded.
// Sign-in is OAuth only, so a missing email never blocks login: OAuth accounts need no verification
// code, and the claim link is only needed for purchases made straight on Whop. Those buyers can open
// the claim page from their dashboard; the send is logged as [EMAIL DISABLED] instead of silently lost.
const EMAILS_ENABLED = process.env.ENABLE_EMAILS === "true";

// Owner alerts. The keys live in Vercel's environment variables, not the admin settings, because
// settings are in the database and a "database is down" alert must still send.
const telegram = () => ({ token: process.env.TELEGRAM_BOT_TOKEN, chat: process.env.TELEGRAM_CHAT_ID });
const email = () => ({ key: process.env.RESEND_API_KEY, to: process.env.ALERT_EMAIL });

export const notifyChannels = () => ({
  // Keys can be set while the master switch is off, so show the real sending state.
  telegram: EMAILS_ENABLED && Boolean(telegram().token && telegram().chat),
  email: EMAILS_ENABLED && Boolean(email().key && email().to),
});

async function post(url: string, init: RequestInit) {
  const res = await fetch(url, { ...init, method: "POST", signal: AbortSignal.timeout(8000) });
  if (!res.ok) throw new Error(`${new URL(url).host} said ${res.status}: ${(await res.text()).slice(0, 200)}`);
}

/** Sends one of the site's emails from the verified domain. Never throws: a failed email must not block the action. */
export async function sendEmail(key: EmailKey, to: string, vars: EmailVars) {
  if (!EMAILS_ENABLED) {
    // The subject needs the settings and the template, so the template key is logged instead.
    console.log(`[EMAIL DISABLED] Would have sent: ${key} to ${to}`);
    return;
  }
  const api = email().key;
  if (!api) return;
  try {
    const settings = await getSettings();
    // The owner's brand email wins; the verified sending domain is the fallback.
    const fromName = settings.brand.name || "VisualBuff";
    // Resend only accepts senders on a domain verified in the account, so the fallback must be
    // the verified sending subdomain. A brand email on another domain gets a 403 from Resend.
    const fromEmail = settings.brand.supportEmail || "noreply@send.visualbuff.akkharlabs.com";
    const { subject, text, html } = renderEmail(key, baseUrl(), vars, settings.emails[key]);
    await post("https://api.resend.com/emails", {
      headers: { "content-type": "application/json", authorization: `Bearer ${api}` },
      body: JSON.stringify({ from: `${fromName} <${fromEmail}>`, to, subject, text, html }),
    });
  } catch (e) {
    console.error(`Email ${key} not sent:`, e);
  }
}

/** Adds someone who ticked "email me updates" to Kit. Never throws. */
export async function subscribeToUpdates(to: string, name?: string | null) {
  if (!EMAILS_ENABLED) {
    console.log(`[EMAIL DISABLED] Would have added ${to} to Kit`);
    return;
  }
  const key = process.env.KIT_API_KEY;
  const tag = process.env.KIT_TAG_ID;
  if (!key || !tag) return;
  const headers = { "content-type": "application/json", "x-kit-api-key": key };
  try {
    await post("https://api.kit.com/v4/subscribers", { headers, body: JSON.stringify({ email_address: to, first_name: name ?? undefined }) });
    await post(`https://api.kit.com/v4/tags/${tag}/subscribers`, { headers, body: JSON.stringify({ email_address: to }) });
  } catch (e) {
    console.error("Kit subscribe failed:", e);
  }
}

/** Sends an update to everyone tagged in Kit. Throws so the admin sees why it failed. */
export async function sendKitBroadcast(subject: string, content: string) {
  if (!EMAILS_ENABLED) {
    console.log(`[EMAIL DISABLED] Would have broadcast: ${subject}`);
    return;
  }
  const key = process.env.KIT_API_KEY;
  const tag = Number(process.env.KIT_TAG_ID);
  if (!key || !tag) throw new Error("KIT_API_KEY or KIT_TAG_ID isn't set in Vercel.");
  await post("https://api.kit.com/v4/broadcasts", {
    headers: { "content-type": "application/json", "x-kit-api-key": key },
    body: JSON.stringify({ subject, content, public: false, send_at: new Date().toISOString(), subscriber_filter: [{ all: [{ type: "tag", ids: [tag] }] }] }),
  });
}

/** Sends to every configured channel and returns how many worked. Never throws: an alert must not break the page. */
export async function notify(subject: string, text: string) {
  if (!EMAILS_ENABLED) {
    console.log(`[EMAIL DISABLED] Would have notified: ${subject}`);
    return 0;
  }
  const { token, chat } = telegram();
  const { key, to } = email();
  const json = { "content-type": "application/json" };
  const sends = [
    ...(token && chat ? [post(`https://api.telegram.org/bot${token}/sendMessage`, { headers: json, body: JSON.stringify({ chat_id: chat, text: `${subject}\n\n${text}`.slice(0, 4000) }) })] : []),
    // Resend's shared sender only reaches the address the Resend account signed up with, which is all an owner alert needs.
    ...(key && to ? [post("https://api.resend.com/emails", { headers: { ...json, authorization: `Bearer ${key}` }, body: JSON.stringify({ from: "VisualBuff <onboarding@resend.dev>", to, subject, text }) })] : []),
  ];
  const results = await Promise.allSettled(sends);
  for (const r of results) if (r.status === "rejected") console.error("Alert not sent:", r.reason);
  return results.filter((r) => r.status === "fulfilled").length;
}

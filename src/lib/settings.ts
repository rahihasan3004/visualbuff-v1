import "server-only";
import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import { db } from "@/db";
import { settings as settingsTable } from "@/db/schema";
import { appSecret } from "./config";
import type { EmailKey, EmailOverride } from "./email-templates";

// Everything the site owner configures from the admin panel. Stored per section, encrypted with a
// key derived from APP_SECRET (so database backups never contain usable API keys).

export type AppSettings = {
  brand: { name: string; tagline: string; accent: string; supportEmail: string; logo: string | null; companionPackage: string; affiliateUrl: string };
  google: { clientId: string; clientSecret: string };
  whop: { apiKey: string; accountId: string; webhookSecret: string; webhookId: string };
  starter: { fonts: number; resources: number };
  emails: Partial<Record<EmailKey, EmailOverride>>;
};

export type SectionKey = keyof AppSettings;

function defaults(): AppSettings {
  return {
    brand: {
      name: "VisualBuff",
      tagline: "Video engines for your AI",
      accent: "#ff6619",
      // Public contact address (footer, privacy page). Empty means "show Discord only".
      // Emails are sent from the Resend-verified domain; see sendEmail in notify.ts.
      supportEmail: "",
      logo: null,
      companionPackage: "visualbuff-companion",
      affiliateUrl: "",
    },
    // Environment variables still work as a fallback (useful for local development).
    google: { clientId: process.env.GOOGLE_CLIENT_ID ?? "", clientSecret: process.env.GOOGLE_CLIENT_SECRET ?? "" },
    whop: { apiKey: process.env.WHOP_API_KEY ?? "", accountId: "", webhookSecret: process.env.WHOP_WEBHOOK_SECRET ?? "", webhookId: "" },
    starter: { fonts: 20, resources: 20 },
    emails: {},
  };
}

// ---------- encryption ----------

const key = () => createHash("sha256").update(`settings:${appSecret()}`).digest();

export function encrypt(plain: string): string {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", key(), iv);
  const body = Buffer.concat([c.update(plain, "utf8"), c.final()]);
  return `v1:${Buffer.concat([iv, c.getAuthTag(), body]).toString("base64")}`;
}

export function decrypt(value: string): string {
  if (!value.startsWith("v1:")) throw new Error("Unknown settings format");
  const raw = Buffer.from(value.slice(3), "base64");
  const d = createDecipheriv("aes-256-gcm", key(), raw.subarray(0, 12));
  d.setAuthTag(raw.subarray(12, 28));
  return Buffer.concat([d.update(raw.subarray(28)), d.final()]).toString("utf8");
}

// ---------- read / write ----------

const g = globalThis as unknown as { __settings?: { at: number; value: AppSettings } };
// Read on nearly every request (151k reads in the live database): keep 60 s. Saving clears it on that server at once.
const TTL_MS = 60_000;

export async function getSettings(): Promise<AppSettings> {
  const hit = g.__settings;
  if (hit && Date.now() - hit.at < TTL_MS) return hit.value;
  const out = defaults();
  let stored = 0;
  let failed = 0;
  for (const row of await db.select().from(settingsTable)) {
    if (!(row.key in out)) continue;
    stored++;
    try {
      const saved = JSON.parse(decrypt(row.value));
      const k = row.key as SectionKey;
      // Empty saved strings don't override env fallbacks.
      const merged = { ...out[k] } as Record<string, unknown>;
      for (const [f, v] of Object.entries(saved)) if (v !== "" && v !== undefined) merged[f] = v;
      (out as Record<string, unknown>)[k] = merged;
    } catch {
      failed++;
      console.error(`CRITICAL: Settings decryption failed for section "${row.key}". APP_SECRET may have changed. Re-enter it in the admin panel.`);
    }
  }
  // Every stored section failing means APP_SECRET changed: raise an error instead of silently serving defaults,
  // which the admin panel would then save over the (still recoverable) real config.
  if (stored > 0 && failed === stored && process.env.NODE_ENV === "production") {
    throw new Error("Settings could not be decrypted. APP_SECRET may have changed; restore it and redeploy.");
  }
  g.__settings = { at: Date.now(), value: out };
  return out;
}

export async function saveSection<K extends SectionKey>(section: K, value: AppSettings[K]) {
  const v = encrypt(JSON.stringify(value));
  await db
    .insert(settingsTable)
    .values({ key: section, value: v, updatedAt: new Date() })
    .onConflictDoUpdate({ target: settingsTable.key, set: { value: v, updatedAt: new Date() } });
  g.__settings = undefined;
}

// Raw, non-section values (e.g. the one-time setup code hash).
export async function getRaw(k: string): Promise<string | null> {
  const rows = await db.select().from(settingsTable);
  const row = rows.find((r) => r.key === k);
  return row ? decrypt(row.value) : null;
}

export async function setRaw(k: string, value: string) {
  const v = encrypt(value);
  await db
    .insert(settingsTable)
    .values({ key: k, value: v, updatedAt: new Date() })
    .onConflictDoUpdate({ target: settingsTable.key, set: { value: v, updatedAt: new Date() } });
}

export const mask = (s: string) => (s ? `${s.slice(0, 7)}…${s.slice(-4)}` : "");

export async function getBrand() {
  return (await getSettings()).brand;
}

export const whopReady = async () => Boolean((await getSettings()).whop.apiKey);
export const googleReady = async () => {
  const s = (await getSettings()).google;
  return Boolean(s.clientId && s.clientSecret);
};

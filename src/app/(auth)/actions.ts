"use server";
import { claimPendingMemberships } from "@/lib/whop";

import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { users } from "@/db/schema";
import { createSession, destroySession, hashPassword, safeNext, verifyPassword } from "@/lib/auth";
import { adminEmails } from "@/lib/config";
import { randomCode, sha256 } from "@/lib/crypto";
import { sendEmail, subscribeToUpdates } from "@/lib/notify";
import { clientIp, overLimit } from "@/lib/rate-limit";

export type AuthState = { error?: string; message?: string } | undefined;

const RESEND_COOLDOWN_MS = 3 * 60_000;
const RESEND_DAILY_MAX = 10;

// Password signup and login are off: the site uses OAuth (Google) only.
// Set PASSWORD_AUTH_ENABLED=true to turn them back on.
const PASSWORD_AUTH_ENABLED: boolean = false;

// The OTP step is not used for OAuth accounts, which are verified by the provider.
const REQUIRE_EMAIL_VERIFICATION: boolean = false;

const credentials = z.object({
  email: z.string().trim().toLowerCase().email("Enter a valid email"),
  password: z.string().min(8, "Password must be at least 8 characters").max(200),
});

export async function signup(_: AuthState, form: FormData): Promise<AuthState> {
  if (!PASSWORD_AUTH_ENABLED) return { error: "Please use Google to sign in." };
  const parsed = credentials.safeParse({ email: form.get("email"), password: form.get("password") });
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const name = String(form.get("name") ?? "").trim().slice(0, 100) || null;
  const { email, password } = parsed.data;
  if (await overLimit(`signup:${await clientIp()}`, 10, 3600)) return { error: "Too many sign-ups from this network. Try again in an hour." };

  const [existing] = await db
    .select({ id: users.id, passwordHash: users.passwordHash, googleId: users.googleId, emailVerified: users.emailVerified })
    .from(users)
    .where(eq(users.email, email));
  // A Whop payment can create the account before this signup. It has no password and no Google link,
  // so the person who owns the email sets their password here instead of hitting a dead end.
  if (existing && existing.emailVerified && !existing.passwordHash && !existing.googleId) {
    await db
      .update(users)
      .set({ passwordHash: await hashPassword(password), name: name ?? undefined })
      .where(eq(users.id, existing.id));
    await claimPendingMemberships(email);
    if (form.get("updates") === "on") await subscribeToUpdates(email, name);
    await createSession(existing.id);
    redirect("/dashboard");
  }
  // Generic wording on purpose: naming the existing account would let anyone enumerate registered emails.
  if (existing) return { error: "Couldn't create an account with that email. If you already have one, log in; otherwise try a different email." };

  // Verification is off by default, so the account opens at once. The code flow stays for later.
  const code = REQUIRE_EMAIL_VERIFICATION ? randomCode() : null;
  const [user] = await db
    .insert(users)
    .values({
      email,
      name,
      passwordHash: await hashPassword(password),
      role: adminEmails().includes(email) ? "admin" : "user",
      emailVerified: code === null,
      verificationToken: code ? sha256(code) : null,
      verificationTokenExpiresAt: code ? new Date(Date.now() + 15 * 60_000) : null,
      verificationLastSentAt: code ? new Date() : null,
    })
    .returning();
  if (code) {
    // The code goes out by email and works for 15 minutes. The account opens after it is entered.
    await sendEmail("verifyEmail", user.email, { name: user.name, code });
    await claimPendingMemberships(user.email);
    if (form.get("updates") === "on") await subscribeToUpdates(user.email, user.name);
    redirect(`/verify-email?email=${encodeURIComponent(user.email)}`);
  }
  await claimPendingMemberships(user.email);
  if (form.get("updates") === "on") await subscribeToUpdates(user.email, user.name);
  await createSession(user.id);
  redirect("/dashboard");
}

// Finishes signup: a correct, unexpired code verifies the email and logs the user in.
export async function verifyEmail(_: AuthState, form: FormData): Promise<AuthState> {
  const code = String(form.get("code") ?? "").trim();
  if (!/^\d{6}$/.test(code)) return { error: "Enter the 6-digit code from the email." };
  if (await overLimit(`verify:${await clientIp()}`, 20, 900)) return { error: "Too many attempts. Wait 15 minutes and try again." };

  const [user] = await db.select().from(users).where(eq(users.verificationToken, sha256(code)));
  if (!user || user.emailVerified) return { error: "That code is not right. Check the email and try again." };
  if (!user.verificationTokenExpiresAt || user.verificationTokenExpiresAt.getTime() < Date.now()) {
    return { error: "That code has expired. Ask support for a new one." };
  }

  await db
    .update(users)
    .set({ emailVerified: true, verificationToken: null, verificationTokenExpiresAt: null })
    .where(eq(users.id, user.id));
  await createSession(user.id);
  redirect("/dashboard");
}

// Sends a fresh signup code. Three-minute cooldown, then at most 10 sends per email in 24 hours.
export async function resendVerificationCode(email: string): Promise<AuthState> {
  const address = z.string().trim().toLowerCase().email().safeParse(email);
  if (!address.success) return { error: "Enter a valid email." };
  const to = address.data;

  const [user] = await db
    .select({ id: users.id, name: users.name, emailVerified: users.emailVerified, lastSentAt: users.verificationLastSentAt })
    .from(users)
    .where(eq(users.email, to));
  if (!user) return { error: "No account needs a code for that email." };
  if (user.emailVerified) return { error: "That email is already verified. You can log in." };

  if (user.lastSentAt && Date.now() - user.lastSentAt.getTime() < RESEND_COOLDOWN_MS) {
    return { error: "Please wait 3 minutes before requesting a new code." };
  }
  // Counts real sends only: the cooldown check above returns before this line.
  if (await overLimit(`resend-verify:${to}`, RESEND_DAILY_MAX, 86_400)) {
    return { error: "You have reached the limit for today. Try again tomorrow." };
  }

  const code = randomCode();
  await db
    .update(users)
    .set({ verificationToken: sha256(code), verificationTokenExpiresAt: new Date(Date.now() + 15 * 60_000), verificationLastSentAt: new Date() })
    .where(eq(users.id, user.id));
  await sendEmail("verifyEmail", to, { name: user.name, code });
  return { message: "A new code is on its way. Check your inbox." };
}

export async function login(_: AuthState, form: FormData): Promise<AuthState> {
  if (!PASSWORD_AUTH_ENABLED) return { error: "Please use Google to sign in." };
  const parsed = credentials.safeParse({ email: form.get("email"), password: form.get("password") });
  if (!parsed.success) return { error: "Invalid email or password" };
  const { email, password } = parsed.data;
  // Per email stops guessing one account from many networks; per network stops trying many accounts.
  const [byEmail, byIp] = [await overLimit(`login:${email}`, 20, 900), await overLimit(`login-ip:${await clientIp()}`, 60, 900)];
  if (byEmail || byIp) return { error: "Too many attempts. Wait 15 minutes and try again." };
  const [user] = await db.select().from(users).where(eq(users.email, email));
  if (!user?.passwordHash || !(await verifyPassword(password, user.passwordHash))) {
    return { error: user && !user.passwordHash ? "This account uses Google sign-in." : "Invalid email or password" };
  }
  // Verification is not required: unverified accounts can log in.
  // A purchase made earlier with this email turns on now, even if the signup claim missed it.
  await claimPendingMemberships(user.email);
  await createSession(user.id);
  redirect(safeNext(String(form.get("next") ?? "")));
}

export async function logout() {
  await destroySession();
  redirect("/");
}

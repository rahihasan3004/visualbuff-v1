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

export type AuthState = { error?: string } | undefined;

const credentials = z.object({
  email: z.string().trim().toLowerCase().email("Enter a valid email"),
  password: z.string().min(8, "Password must be at least 8 characters").max(200),
});

export async function signup(_: AuthState, form: FormData): Promise<AuthState> {
  const parsed = credentials.safeParse({ email: form.get("email"), password: form.get("password") });
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const name = String(form.get("name") ?? "").trim().slice(0, 100) || null;
  const { email, password } = parsed.data;
  if (await overLimit(`signup:${await clientIp()}`, 10, 3600)) return { error: "Too many sign-ups from this network. Try again in an hour." };

  const [existing] = await db.select({ id: users.id }).from(users).where(eq(users.email, email));
  // Generic wording on purpose: naming the existing account would let anyone enumerate registered emails.
  if (existing) return { error: "Couldn't create an account with that email. If you already have one, log in; otherwise try a different email." };

  // The account starts unverified. The code goes out by email and works for 15 minutes.
  const code = randomCode();
  const [user] = await db
    .insert(users)
    .values({
      email,
      name,
      passwordHash: await hashPassword(password),
      role: adminEmails().includes(email) ? "admin" : "user",
      emailVerified: false,
      verificationToken: sha256(code),
      verificationTokenExpiresAt: new Date(Date.now() + 15 * 60_000),
    })
    .returning();
  await sendEmail("verifyEmail", user.email, { name: user.name, code });
  await claimPendingMemberships(user.email);
  if (form.get("updates") === "on") await subscribeToUpdates(user.email, user.name);
  // No session yet: the account opens after the code is entered.
  redirect(`/verify-email?email=${encodeURIComponent(user.email)}`);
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

export async function login(_: AuthState, form: FormData): Promise<AuthState> {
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
  if (!user.emailVerified) return { error: "Please verify your email before logging in." };
  await createSession(user.id);
  redirect(safeNext(String(form.get("next") ?? "")));
}

export async function logout() {
  await destroySession();
  redirect("/");
}

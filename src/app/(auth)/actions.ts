"use server";
import { claimPendingMemberships } from "@/lib/whop";

import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { users } from "@/db/schema";
import { createSession, destroySession, hashPassword, safeNext, verifyPassword } from "@/lib/auth";
import { adminEmails } from "@/lib/config";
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

  const [user] = await db
    .insert(users)
    .values({
      email,
      name,
      passwordHash: await hashPassword(password),
      role: adminEmails().includes(email) ? "admin" : "user",
    })
    .returning();
  await sendEmail("welcome", user.email, { name: user.name });
  await claimPendingMemberships(user.email);
  if (form.get("updates") === "on") await subscribeToUpdates(user.email, user.name);
  await createSession(user.id);
  redirect(safeNext(String(form.get("next") ?? "")));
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
  await createSession(user.id);
  redirect(safeNext(String(form.get("next") ?? "")));
}

export async function logout() {
  await destroySession();
  redirect("/");
}

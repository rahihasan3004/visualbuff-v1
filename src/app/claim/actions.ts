"use server";

import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { users } from "@/db/schema";
import { createSession, hashPassword } from "@/lib/auth";
import { clientIp, overLimit } from "@/lib/rate-limit";
import { claimPendingMemberships, getPendingMembership, readClaimToken } from "@/lib/whop";

export type ClaimState = { error?: string } | undefined;

const passwordField = z.string().min(8, "Password must be at least 8 characters").max(200);

// Finishes a direct Whop purchase: the link proves the email, the password opens the account,
// and the pending membership syncs as soon as the account exists.
export async function claimPurchase(_: ClaimState, form: FormData): Promise<ClaimState> {
  if (await overLimit(`claim:${await clientIp()}`, 10, 900)) return { error: "Too many attempts. Wait 15 minutes and try again." };

  const claim = readClaimToken(String(form.get("token") ?? ""));
  if (!claim) return { error: "This link is not valid or has expired. Ask support for a new one." };

  const password = passwordField.safeParse(form.get("password"));
  if (!password.success) return { error: password.error.issues[0].message };

  const pending = await getPendingMembership(claim.membershipId, claim.email);
  if (!pending) return { error: "This purchase is already on an account. Log in to use it." };

  const [existing] = await db.select({ id: users.id }).from(users).where(eq(users.email, claim.email));
  if (existing) return { error: "An account already uses this email. Log in to use your purchase." };

  const name = String(form.get("name") ?? "").trim().slice(0, 100) || null;
  const [user] = await db
    .insert(users)
    .values({ email: claim.email, name, passwordHash: await hashPassword(password.data), emailVerified: true, role: "user" })
    .onConflictDoNothing({ target: users.email })
    .returning({ id: users.id });
  if (!user) return { error: "An account already uses this email. Log in to use your purchase." };

  // The account now exists, so this turns the pending purchase on and removes the pending row.
  await claimPendingMemberships(claim.email);
  await createSession(user.id);
  redirect("/dashboard");
}

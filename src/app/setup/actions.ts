"use server";

import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { users } from "@/db/schema";
import { createSession } from "@/lib/auth";
import { overLimit, clientIp } from "@/lib/rate-limit";
import { adminExists, checkSetupCode, ensureSetupCode, finishSetup } from "@/lib/setup";

export type SetupState = { error?: string } | undefined;

// No password: sign-in is Google only. The same email on the Google button later opens this admin account.
const input = z.object({
  code: z.string().trim().min(4, "Enter the setup code"),
  name: z.string().trim().max(100),
  email: z.string().trim().toLowerCase().email("Enter a valid email"),
});

export async function completeSetup(_: SetupState, form: FormData): Promise<SetupState> {
  if (await overLimit(`setup:${await clientIp()}`, 5, 3600)) return { error: "Too many attempts. Try again later." };
  if (await adminExists()) redirect("/login");
  const parsed = input.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { code, name, email } = parsed.data;
  if (!(await checkSetupCode(code))) return { error: "That setup code isn't right. Check the server log for the latest code." };

  const [existing] = await db.select().from(users).where(eq(users.email, email));
  let userId: string;
  if (existing) {
    await db
      .update(users)
      .set({ role: "admin", emailVerified: true, name: name || existing.name })
      .where(eq(users.id, existing.id));
    userId = existing.id;
  } else {
    const [u] = await db.insert(users).values({ email, name: name || null, role: "admin", emailVerified: true }).returning();
    userId = u.id;
  }
  await finishSetup();
  // Password login is off, so the new admin is signed in here. Later they use Google with this email.
  await createSession(userId);
  redirect("/dashboard");
}

export async function newSetupCode() {
  if (await adminExists()) redirect("/login");
  await ensureSetupCode(true);
  redirect("/setup?new=1");
}

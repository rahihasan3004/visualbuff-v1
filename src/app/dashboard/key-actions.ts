"use server";

import { revalidatePath } from "next/cache";
import { and, count, eq, isNull, sql } from "drizzle-orm";
import { db } from "@/db";
import { apiKeys, oauthTokens } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { newApiKey } from "@/lib/tokens";

export type KeyState = { key?: string; error?: string } | undefined;

const MAX_KEYS = 10;

export async function createApiKey(_: KeyState, form: FormData): Promise<KeyState> {
  const user = await requireUser("/dashboard");
  const name = String(form.get("name") ?? "").trim().slice(0, 60) || "API key";
  const { key, prefix, hash } = newApiKey();
  // Count and insert in one transaction, so two clicks can't pass the limit together.
  let created: boolean;
  try {
    created = await db.transaction(async (tx) => {
      // One transaction-scoped lock per user, so two parallel requests count and insert one at a time.
      // A plain FOR UPDATE is not allowed with count(), so this advisory lock guards the limit.
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${user.id}))`);
      const [{ n }] = await tx
        .select({ n: count() })
        .from(apiKeys)
        .where(and(eq(apiKeys.userId, user.id), isNull(apiKeys.revokedAt)));
      if (n >= MAX_KEYS) throw new Error("Limit reached");
      await tx.insert(apiKeys).values({ userId: user.id, name, prefix, hash });
      return true;
    });
  } catch (e) {
    if (!(e instanceof Error && e.message === "Limit reached")) throw e;
    created = false;
  }
  if (!created) return { error: `You can have up to ${MAX_KEYS} active keys. Revoke one first.` };
  revalidatePath("/dashboard");
  return { key };
}

export async function revokeApiKey(form: FormData) {
  const user = await requireUser("/dashboard");
  await db
    .update(apiKeys)
    .set({ revokedAt: new Date() })
    .where(and(eq(apiKeys.id, String(form.get("id"))), eq(apiKeys.userId, user.id)));
  revalidatePath("/dashboard");
}

export async function disconnectApp(form: FormData) {
  const user = await requireUser("/dashboard");
  await db
    .update(oauthTokens)
    .set({ revokedAt: new Date() })
    .where(and(eq(oauthTokens.clientId, String(form.get("clientId"))), eq(oauthTokens.userId, user.id), isNull(oauthTokens.revokedAt)));
  revalidatePath("/dashboard");
}

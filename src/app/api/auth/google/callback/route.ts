import { cookies } from "next/headers";
import { claimPendingMemberships } from "@/lib/whop";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { users } from "@/db/schema";
import { createSession, safeNext } from "@/lib/auth";
import { adminEmails, baseUrl } from "@/lib/config";
import { sendEmail } from "@/lib/notify";
import { getSettings } from "@/lib/settings";

type GoogleUser = { sub: string; email: string; email_verified: boolean; name?: string };

// Google must answer within 8 s. Without this a slow Google leaves the callback hanging until the platform kills it.
const GOOGLE_TIMEOUT_MS = 8000;
const FAILED = () => Response.redirect(`${baseUrl()}/login?error=google_failed`, 302);

export async function GET(req: Request) {
  const url = new URL(req.url);
  const jar = await cookies();
  const state = jar.get("fw_g_state")?.value;
  const next = safeNext(jar.get("fw_g_next")?.value);
  jar.delete("fw_g_state");
  jar.delete("fw_g_next");

  const code = url.searchParams.get("code");
  if (!code || !state || url.searchParams.get("state") !== state) {
    return Response.redirect(`${baseUrl()}/login?error=google`, 302);
  }

  const google = (await getSettings()).google;
  let info: GoogleUser;
  try {
    const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code,
        client_id: google.clientId,
        client_secret: google.clientSecret,
        redirect_uri: `${baseUrl()}/api/auth/google/callback`,
        grant_type: "authorization_code",
      }),
      signal: AbortSignal.timeout(GOOGLE_TIMEOUT_MS),
    });
    if (!tokenRes.ok) return Response.redirect(`${baseUrl()}/login?error=google`, 302);
    const { access_token } = (await tokenRes.json()) as { access_token: string };

    const infoRes = await fetch("https://openidconnect.googleapis.com/v1/userinfo", {
      headers: { authorization: `Bearer ${access_token}` },
      signal: AbortSignal.timeout(GOOGLE_TIMEOUT_MS),
    });
    info = (await infoRes.json()) as GoogleUser;
    if (!infoRes.ok || !info.email || !info.email_verified) {
      return Response.redirect(`${baseUrl()}/login?error=google`, 302);
    }
  } catch {
    // A timeout, a dropped connection or a body that is not JSON lands here. Send the user back, don't crash.
    return FAILED();
  }
  const email = info.email.toLowerCase();

  // Link by Google id first, then by verified email (so password users can add Google later).
  let [user] = await db.select().from(users).where(eq(users.googleId, info.sub));
  if (!user) {
    [user] = await db.select().from(users).where(eq(users.email, email));
    if (user) {
      // Google proved this address, so a password account that never verified now counts as verified.
      await db
        .update(users)
        .set({ googleId: info.sub, ...(user.emailVerified ? {} : { emailVerified: true }) })
        .where(eq(users.id, user.id));
    } else {
      [user] = await db
        .insert(users)
        // Google already proved the address, so the account starts verified.
        .values({ email, name: info.name ?? null, googleId: info.sub, emailVerified: true, role: adminEmails().includes(email) ? "admin" : "user" })
        .returning();
      await sendEmail("welcome", user.email, { name: user.name });
      await claimPendingMemberships(user.email);
    }
  } else if (!user.emailVerified) {
    // Found by Google id: Google already verified the address, so finish verifying the account too.
    await db.update(users).set({ emailVerified: true }).where(eq(users.id, user.id));
  }
  await createSession(user.id);
  return Response.redirect(`${baseUrl()}${next}`, 302);
}

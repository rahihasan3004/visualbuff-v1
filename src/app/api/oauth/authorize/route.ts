import { eq } from "drizzle-orm";
import { db } from "@/db";
import { oauthClients, oauthCodes } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { baseUrl } from "@/lib/config";
import { randomToken, sha256 } from "@/lib/crypto";
import { clientIp, overLimit } from "@/lib/rate-limit";

// Consent form target. The session cookie is SameSite=Lax, so it is never sent on a
// cross-site POST; the Origin check is a second guard against CSRF.
export async function POST(req: Request) {
  // Consent can create codes in a loop, so cap it per IP before any database work.
  if (await overLimit(`oauth-consent:${await clientIp()}`, 20, 60)) return new Response("Too many requests", { status: 429, headers: { "retry-after": "60" } });
  const origin = req.headers.get("origin");
  // Missing Origin fails closed too: a cross-site form POST can omit the header.
  if (!origin || origin !== new URL(baseUrl()).origin) return new Response("Bad origin", { status: 403 });

  const user = await getCurrentUser();
  if (!user) return new Response("Not signed in", { status: 401 });

  const form = await req.formData();
  const get = (k: string) => String(form.get(k) ?? "");
  const clientId = get("client_id");
  const redirectUri = get("redirect_uri");
  const [client] = await db.select().from(oauthClients).where(eq(oauthClients.clientId, clientId));
  if (!client || !client.redirectUris.includes(redirectUri)) return new Response("Invalid client", { status: 400 });

  const target = new URL(redirectUri);
  if (get("state")) target.searchParams.set("state", get("state"));

  if (get("decision") !== "approve") {
    target.searchParams.set("error", "access_denied");
    return Response.redirect(target.toString(), 302);
  }

  // PKCE only: S256, and the challenge is a 43-character base64url SHA-256 digest. Anything else is refused.
  // The consent form may send the method; when it does not, S256 is the only method this server accepts.
  const method = get("code_challenge_method") || "S256";
  if (method !== "S256") return new Response("code_challenge_method must be S256", { status: 400 });
  const challenge = get("code_challenge");
  if (!/^[A-Za-z0-9_-]{43}$/.test(challenge)) return new Response("Invalid code_challenge", { status: 400 });
  const code = randomToken();
  await db.insert(oauthCodes).values({
    codeHash: sha256(code),
    clientId,
    userId: user.id,
    redirectUri,
    codeChallenge: challenge,
    resource: get("resource") || null,
    expiresAt: new Date(Date.now() + 5 * 60_000),
  });
  target.searchParams.set("code", code);
  return Response.redirect(target.toString(), 302);
}

import { getCurrentUser, isAdmin } from "@/lib/auth";

// The header asks this from the browser, so public pages can be cached for everyone and still show the right links.
export async function GET() {
  const user = await getCurrentUser();
  return Response.json(
    { signedIn: Boolean(user), admin: Boolean(user && isAdmin(user)), name: user?.name ?? null, email: user?.email ?? null },
    { headers: { "cache-control": "private, no-store" } },
  );
}

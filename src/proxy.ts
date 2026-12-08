import { NextResponse, type NextRequest } from "next/server";

// Affiliate links point at this site with ?a=<affiliate>. Remember the code for 30 days (the latest link wins)
// so it survives sign-up and login; startCheckout passes it to Whop, which credits the affiliate.
const AFFILIATE_COOKIE = "ms_aff";

export function proxy(req: NextRequest) {
  const code = req.nextUrl.searchParams.get("a")?.trim() ?? "";
  const res = NextResponse.next();
  if (/^[A-Za-z0-9_.-]{1,64}$/.test(code)) {
    res.cookies.set(AFFILIATE_COOKIE, code, { maxAge: 60 * 60 * 24 * 30, httpOnly: true, sameSite: "lax", secure: true, path: "/" });
  }
  return res;
}

// Only runs on page visits that carry ?a=, so other requests pay nothing.
export const config = {
  matcher: [{ source: "/((?!api|_next/static|_next/image|favicon.ico).*)", has: [{ type: "query", key: "a" }] }],
};

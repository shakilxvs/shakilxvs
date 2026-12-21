import { getSessionCookie } from "better-auth/cookies";
import { NextResponse, type NextRequest } from "next/server";
import { PROTECTED_PREFIXES, buildCsp, matchesPrefix } from "@/lib/security/csp";

/**
 * Runs only on the dynamic areas (see matcher); public pages stay static on the CDN.
 * 1. Protected areas without a session cookie go straight to sign-in (cheap, no DB).
 *    The real check is requireRole() on the server; the cookie check is only a fast path.
 * 2. Sets a strict nonce-based CSP; Next applies the nonce to its own scripts.
 */
export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;

  if (matchesPrefix(pathname, PROTECTED_PREFIXES) && !getSessionCookie(request)) {
    const url = request.nextUrl.clone();
    url.pathname = "/sign-in";
    url.search = "";
    url.searchParams.set("next", pathname + search);
    return NextResponse.redirect(url);
  }

  const nonce = Buffer.from(crypto.randomUUID()).toString("base64");
  const csp = buildCsp({
    nonce,
    dev: process.env.NODE_ENV === "development",
    preview: process.env.VERCEL_ENV === "preview",
    upgrade: process.env.VERCEL === "1",
  });

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-nonce", nonce);
  requestHeaders.set("Content-Security-Policy", csp);

  const response = NextResponse.next({ request: { headers: requestHeaders } });
  response.headers.set("Content-Security-Policy", csp);
  return response;
}

export const config = {
  matcher: [
    "/admin/:path*",
    "/hub/:path*",
    "/portal/:path*",
    "/account/:path*",
    "/sign-in/:path*",
    "/two-factor/:path*",
    "/forgot-password/:path*",
    "/reset-password/:path*",
  ],
};

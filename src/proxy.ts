import { getSessionCookie } from "better-auth/cookies";
import { NextResponse, type NextRequest } from "next/server";
import { EDITOR_PREVIEW_PREFIX, PROTECTED_PREFIXES, buildCsp, matchesPrefix } from "@/lib/security/csp";
import { checkUsername } from "@/modules/portfolio/username";
import { SHOP_PREFIX, isShopHost, stripShopPrefix } from "@/modules/shop/urls";

const PORTFOLIO_PAGE = /^\/u\/([a-z][a-z0-9-]{2,29})\/?$/;
const PORTFOLIO_PROXY_HEADER = "x-portfolio-proxy";

/** Dynamic areas that get the per-request nonce CSP (kept in step with the matcher below). */
const NONCE_AREAS = ["/admin", "/hub", "/portal", "/account", EDITOR_PREVIEW_PREFIX, "/sign-in", "/two-factor", "/forgot-password", "/reset-password"];

/**
 * Runs only where needed (see matcher); public pages stay static on the CDN.
 * 1. Shop host (shop.shakilxvs.com, shop.localhost): rewrites every page path to /shop/*.
 *    `?shop=1` does the same on any host (preview URLs). The /shop path works anywhere.
 *    Shop pages keep the static CSP from next.config.ts; no nonce, no session work.
 * 2. Protected areas without a session cookie go straight to sign-in (cheap, no DB).
 *    The real check is requireRole() on the server; the cookie check is only a fast path.
 * 3. Sets a strict nonce-based CSP; Next applies the nonce to its own scripts.
 */
export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;

  // Member portfolios live at <name>.shakilxvs.com (Cloudflare Worker → /u/<name>). On production
  // the bare /u/<name> page sends visitors there; the Worker's own requests carry its header.
  const portfolio = pathname.match(PORTFOLIO_PAGE);
  if (portfolio) {
    // Same switch as subdomainsLive() in src/modules/portfolio/urls.ts.
    // Reserved names (www, shop, api…) are never sent to a subdomain: /u/www is just a 404 here.
    if (
      process.env.VERCEL_ENV === "production" &&
      process.env.PORTFOLIO_SUBDOMAINS === "on" &&
      !request.headers.get(PORTFOLIO_PROXY_HEADER) &&
      checkUsername(portfolio[1]).ok
    ) {
      return NextResponse.redirect(`https://${portfolio[1]}.shakilxvs.com/`, 308);
    }
    return NextResponse.next();
  }

  const shopHost = isShopHost(request.headers.get("host"));
  if (shopHost || request.nextUrl.searchParams.get("shop") === "1") {
    if (pathname === SHOP_PREFIX || pathname.startsWith(`${SHOP_PREFIX}/`)) return NextResponse.next();
    const url = request.nextUrl.clone();
    url.pathname = `${SHOP_PREFIX}${pathname === "/" ? "" : pathname}`;
    return NextResponse.rewrite(url);
  }

  // Once the subdomain is live (NEXT_PUBLIC_SHOP_URL), the /shop path on the main site sends people there.
  const shopUrl = process.env.NEXT_PUBLIC_SHOP_URL;
  if (pathname === SHOP_PREFIX || pathname.startsWith(`${SHOP_PREFIX}/`)) {
    if (!shopUrl) return NextResponse.next();
    return NextResponse.redirect(`${shopUrl.replace(/\/$/, "")}${stripShopPrefix(pathname)}${search}`, 308);
  }

  if (!matchesPrefix(pathname, NONCE_AREAS)) return NextResponse.next();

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
    editorFrame: matchesPrefix(pathname, [EDITOR_PREVIEW_PREFIX]),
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
    "/preview/:path*",
    "/sign-in/:path*",
    "/two-factor/:path*",
    "/forgot-password/:path*",
    "/reset-password/:path*",
    "/join/:path*",
    "/shop/:path*",
    "/u/:path*",
    // Page paths only (no build assets, API routes or files with an extension), on the shop
    // host or with ?shop=1. Literal strings: Next reads this config at build time.
    { source: "/((?!_next/|api/|.*\\.[A-Za-z0-9]+$).*)", has: [{ type: "host", value: "shop\\..+" }] },
    { source: "/((?!_next/|api/|.*\\.[A-Za-z0-9]+$).*)", has: [{ type: "query", key: "shop", value: "1" }] },
  ],
};

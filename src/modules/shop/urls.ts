import { siteUrl } from "@/lib/site-url";

/**
 * Where the shop lives.
 * - shop.shakilxvs.com (and shop.localhost): the proxy rewrites every path to /shop/*.
 * - Any other host: the /shop path works directly (previews, and before the subdomain is added).
 * Links are written with the /shop prefix; <ShopLink> drops it in the browser on the shop host.
 */
export const SHOP_PREFIX = "/shop";

export function isShopHost(host: string | null | undefined): boolean {
  return /^shop\.[^.]/i.test(host ?? "");
}

/** "/cart" -> "/shop/cart", "/" -> "/shop". */
export function shopPath(p = "/"): string {
  const clean = p.startsWith("/") ? p : `/${p}`;
  return clean === "/" ? SHOP_PREFIX : `${SHOP_PREFIX}${clean}`;
}

/** "/shop/cart" -> "/cart" (for the shop host); other paths unchanged. */
export function stripShopPrefix(p: string): string {
  if (p === SHOP_PREFIX) return "/";
  return p.startsWith(`${SHOP_PREFIX}/`) || p.startsWith(`${SHOP_PREFIX}?`) ? p.slice(SHOP_PREFIX.length) : p;
}

/** Absolute shop URL for emails, sitemap, llms.txt and canonical tags. */
export function shopUrl(p = "/"): string {
  const sub = process.env.NEXT_PUBLIC_SHOP_URL?.replace(/\/$/, "");
  if (sub) return `${sub}${p === "/" ? "" : p}` || sub;
  return `${siteUrl()}${shopPath(p)}`;
}

/** The link the main site's footer uses. */
export function shopHomeHref(): string {
  return process.env.NEXT_PUBLIC_SHOP_URL ? shopUrl("/") : SHOP_PREFIX;
}

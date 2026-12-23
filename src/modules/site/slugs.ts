import { SYSTEM_PAGES } from "./sections/registry";
import { LEGACY_REDIRECTS } from "@/lib/legacy-redirects";

/**
 * Top-level paths a custom page may not take: every route the app already serves, plus the
 * built-in pages' slugs. Keep in step with src/app (a unit test checks the folders). Pure module.
 */
export const ROUTE_SLUGS = [
  "about",
  "account",
  "admin",
  "api",
  "careers",
  "contact",
  "forgot-password",
  "hub",
  "identity",
  "insights",
  "join",
  "log",
  "pay",
  "payment",
  "portal",
  "preview",
  "privacy",
  "projects",
  "reset-password",
  "review",
  "services",
  "shop",
  "sign-in",
  "sign-up",
  "subscribe",
  "team",
  "terms",
  "testimonial",
  "two-factor",
  "u",
  "unsubscribe",
  "work",
  // Files and framework paths at the root.
  "sitemap.xml",
  "robots.txt",
  "llms.txt",
  "manifest.webmanifest",
  "opengraph-image",
  "og.png",
  "icon",
  "apple-icon",
  "_next",
] as const;

/** First path segments the legacy-site 301s answer (/blog, /reviews, /apps, ...): a custom page there would never show. */
const LEGACY_SLUGS = LEGACY_REDIRECTS.map((r) => r.source.split("/")[1]).filter(Boolean);

export const RESERVED_SLUGS: ReadonlySet<string> = new Set([...ROUTE_SLUGS, ...SYSTEM_PAGES.map((p) => p.slug), ...LEGACY_SLUGS]);

export const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** Why a slug can't be used for a custom page, or null when it can. */
export function slugProblem(slug: string): string | null {
  if (!slug) return "Add a URL slug.";
  if (slug.length > 60) return "Keep the slug under 60 characters.";
  if (!SLUG_PATTERN.test(slug)) return "Use lowercase letters, numbers and single dashes.";
  if (RESERVED_SLUGS.has(slug)) return "That address is already used by the site. Pick another.";
  return null;
}

/** The public path of a page by slug. */
export function pagePath(slug: string): string {
  const sys = SYSTEM_PAGES.find((p) => p.slug === slug);
  return sys ? sys.path : `/${slug}`;
}

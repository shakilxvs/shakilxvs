/**
 * How the Cloudflare Worker on `*.shakilxvs.com/*` maps a portfolio host to the app. Pure, so it
 * is unit-tested here and bundled into the Worker (workers/portfolio-proxy).
 *
 *   alice.shakilxvs.com/          → https://shakilxvs.com/u/alice
 *   alice.shakilxvs.com/vcard     → https://shakilxvs.com/u/alice/vcard
 *   alice.shakilxvs.com/_next/... → https://shakilxvs.com/_next/... (shared assets, beacon API, fonts)
 */
import { checkUsername, RESERVED_USERNAMES } from "./username";

export const APEX = "shakilxvs.com";

/** Paths served by the main app as they are (scripts, styles, fonts, icons, the view beacon). */
const PASS_PREFIXES = ["/_next/", "/api/portfolio/", "/fonts/", "/icons/", "/.well-known/vercel/"];
/** Vercel BotID's challenge files sit under a UUID-named folder on the same origin. */
const BOTID_PATH = /^\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\//;
const PASS_FILES = new Set(["/favicon.ico", "/icon.svg", "/apple-icon.png", "/robots.txt"]);
/** Pages under /u/<name> a visitor may open. */
const PORTFOLIO_PATHS = new Set(["/", "/vcard", "/opengraph-image"]);

export type ProxyTarget =
  | { kind: "portfolio"; username: string; url: string }
  | { kind: "asset"; url: string }
  /** One of our own names (www, shop, mail, api…): never a portfolio, left to its own origin. */
  | { kind: "pass"; label: string }
  | { kind: "not-found"; username: string | null; reason: "host" | "username" | "path" };

/**
 * `apex` is the zone (shakilxvs.com); the e2e suite runs the same Worker on `*.localhost`.
 */
export function mapPortfolioRequest(requestUrl: string, origin = `https://${APEX}`, apex = APEX): ProxyTarget {
  const u = new URL(requestUrl);
  const host = u.hostname.toLowerCase().replace(/\.$/, "");
  const suffix = `.${apex}`;
  if (!host.endsWith(suffix)) return { kind: "not-found", username: null, reason: "host" };
  const label = host.slice(0, -suffix.length);
  // One label only: a.b.shakilxvs.com is never a portfolio.
  if (!label || label.includes(".")) return { kind: "not-found", username: null, reason: "host" };
  if (RESERVED_USERNAMES.has(label)) return { kind: "pass", label };
  if (!checkUsername(label).ok) return { kind: "not-found", username: label, reason: "username" };

  const path = u.pathname;
  if (PASS_FILES.has(path) || PASS_PREFIXES.some((p) => path.startsWith(p)) || BOTID_PATH.test(path)) {
    return { kind: "asset", url: `${origin}${path}${u.search}` };
  }
  const clean = path.length > 1 ? path.replace(/\/+$/, "") || "/" : path;
  if (!PORTFOLIO_PATHS.has(clean)) return { kind: "not-found", username: label, reason: "path" };
  // Query strings are dropped on pages (cache keys stay clean); the OG image keeps its own.
  const search = clean === "/opengraph-image" ? u.search : "";
  return { kind: "portfolio", username: label, url: `${origin}/u/${label}${clean === "/" ? "" : clean}${search}` };
}

/** The public address of a portfolio. */
export function portfolioHost(username: string): string {
  return `${username}.${APEX}`;
}

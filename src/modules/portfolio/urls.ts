import { siteUrl } from "@/lib/site-url";
import { portfolioHost } from "./proxy-map";

type Env = Record<string, string | undefined>;

/**
 * Whether `<name>.shakilxvs.com` is the page's address. Production only, and only once the owner
 * turns it on with PORTFOLIO_SUBDOMAINS=on (after the Cloudflare Worker is reachable; see
 * workers/portfolio-proxy/README.md). Until then pages live at shakilxvs.com/u/<name>.
 */
export function subdomainsLive(env: Env = process.env): boolean {
  return env.VERCEL_ENV === "production" && env.PORTFOLIO_SUBDOMAINS === "on";
}

/** Where a visitor opens this portfolio from this deployment. */
export function portfolioUrl(username: string, path = "", env: Env = process.env): string {
  return subdomainsLive(env) ? `https://${portfolioHost(username)}${path}` : `${siteUrl(env)}/u/${username}${path}`;
}

/** The address shown and shared (QR, copy link, vCard, hub). */
export function portfolioPublicUrl(username: string, env: Env = process.env): string {
  return portfolioUrl(username, "", env);
}

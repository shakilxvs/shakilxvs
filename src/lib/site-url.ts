/** The public origin of the live site. Canonical URLs, sitemap and robots use it in production. */
export const PRODUCTION_ORIGIN = "https://shakilxvs.com";

type Env = Record<string, string | undefined>;

/**
 * Absolute origin of this deployment.
 * - NEXT_PUBLIC_SITE_URL wins when set (any environment).
 * - Production is always https://shakilxvs.com, so canonical links never point at a
 *   *.vercel.app alias or a www variant.
 * - Elsewhere: BETTER_AUTH_URL, then Vercel's deployment URL, then localhost.
 */
export function siteUrl(env: Env = process.env): string {
  const explicit = env.NEXT_PUBLIC_SITE_URL;
  if (explicit) return explicit.replace(/\/$/, "");
  if (env.VERCEL_ENV === "production") return PRODUCTION_ORIGIN;
  if (env.BETTER_AUTH_URL) return env.BETTER_AUTH_URL.replace(/\/$/, "");
  if (env.VERCEL_URL) return `https://${env.VERCEL_URL}`;
  return `http://localhost:${env.PORT ?? 3000}`;
}

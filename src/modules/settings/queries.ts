import "server-only";
import { CONTENT_TAGS, readContent } from "@/modules/content/source";
import { seedSettings, type SiteSettings } from "./defaults";
import { dbGetSettings } from "./repo";
import { socialProfilesFrom, type SocialProfile } from "./social";
import { SITE } from "@/lib/site";

/** Public site settings (DB row when the database is the content source, else the seed). */
export function getSiteSettings(): Promise<SiteSettings> {
  return readContent({ tag: CONTENT_TAGS.settings, key: ["site"], db: dbGetSettings, seed: seedSettings });
}

/**
 * Sample content: publishable items marked `sample` (team members, roles, LogBook posts, shop
 * products and Drops). Settings → "Show sample content" decides, on every deployment including
 * production, so the admin counts and the live site always agree (src/modules/samples).
 */
export async function getShowSamples(): Promise<boolean> {
  return (await getSiteSettings()).showPlaceholders;
}

/**
 * Labelled empty slots ("[Pay band]", "[Client logo]", draft tags, photo slots in the story).
 * They follow the same switch on previews but never render on the production deployment, so no
 * bracketed placeholder text can show on shakilxvs.com. Never use this for sample items.
 */
export async function getShowPlaceholders(): Promise<boolean> {
  if (placeholdersForcedOff()) return false;
  return (await getSiteSettings()).showPlaceholders;
}

/** True on Vercel production (or when PLACEHOLDERS=off), where placeholders never render. */
export function placeholdersForcedOff(env: Record<string, string | undefined> = process.env): boolean {
  return env.VERCEL_ENV === "production" || env.PLACEHOLDERS === "off";
}

/**
 * The studio's social profiles, in order, from Admin → Settings → Social links; the studio facts
 * in SITE.socials when none is set (or the settings can't be read). Used by the footer, the
 * "Social presence" block, Organization JSON-LD `sameAs` and the email footer.
 */
export async function getSocialProfiles(): Promise<SocialProfile[]> {
  const settings = await getSiteSettings().catch(() => null);
  return socialProfilesFrom(settings?.socials, SITE.socials);
}

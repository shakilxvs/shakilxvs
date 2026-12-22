import "server-only";
import { CONTENT_TAGS, readContent } from "@/modules/content/source";
import { seedSettings, type SiteSettings } from "./defaults";
import { orgFacts, resolveSeoDefaults, shareCardText, type SeoOrg, type SeoDefaults } from "./seo";
import { dbGetSettings } from "./repo";
import { socialProfilesFrom, type SocialProfile } from "./social";
import { SITE } from "@/lib/site";

/** Public site settings (DB row when the database is the content source, else the seed). */
export async function getSiteSettings(): Promise<SiteSettings> {
  const s = await readContent({ tag: CONTENT_TAGS.settings, key: ["site"], db: dbGetSettings, seed: seedSettings });
  // The data cache outlives deploys: an entry written by an older build may lack newer fields.
  return { ...seedSettings(), ...s, seoDefaults: resolveSeoDefaults(s.seoDefaults) };
}

/** Search and sharing defaults, resolved: the owner's values over the studio facts. */
export async function getSeoDefaults(): Promise<{ seo: SeoDefaults; org: SeoOrg; share: { title: string; kicker: string }; title: string; description: string }> {
  const settings = await getSiteSettings().catch(() => seedSettings());
  const profiles = socialProfilesFrom(settings.socials, SITE.socials);
  const seo = settings.seoDefaults;
  const org = orgFacts(seo, { socials: profiles.map((p) => p.href), seoDescription: settings.seoDescription });
  return { seo, org, share: shareCardText(seo), title: settings.seoTitle || org.name, description: settings.seoDescription || BUILT_IN_DESCRIPTION };
}

/** The root layout's description before any was set in admin. */
export const BUILT_IN_DESCRIPTION = "shakilxvs is a product and technology studio. Founded by Shakil Ahmed.";

/**
 * Sample content: publishable items marked `sample` (team members, roles, LogBook posts, shop
 * products and Drops). Settings → "Show sample content" decides, on every deployment including
 * production, so the admin counts and the live site always agree (src/modules/samples).
 */
export async function getShowSamples(): Promise<boolean> {
  return (await getSiteSettings()).showPlaceholders;
}

/**
 * Labelled empty slots ("[Pay band]", "[Client logo]", draft tags, the story's year slots).
 * Retired: public pages never show a sample or placeholder mark, on any deployment (owner,
 * 2026-12-22), so every slot gated on this renders nothing. Sample items use getShowSamples().
 */
export async function getShowPlaceholders(): Promise<boolean> {
  return false;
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

import "server-only";
import { CONTENT_TAGS, readContent } from "@/modules/content/source";
import { seedSettings, type SiteSettings } from "./defaults";
import { dbGetSettings } from "./repo";

/** Public site settings (DB row when the database is the content source, else the seed). */
export function getSiteSettings(): Promise<SiteSettings> {
  return readContent({ tag: CONTENT_TAGS.settings, key: ["site"], db: dbGetSettings, seed: seedSettings });
}

/**
 * The launch switch for labelled placeholders. Replaces FLAGS.showPlaceholders when the DB is
 * the content source; otherwise it is that flag. Always off on the production deployment, so a
 * labelled placeholder can never show on shakilxvs.com whatever the setting says.
 */
export async function getShowPlaceholders(): Promise<boolean> {
  if (placeholdersForcedOff()) return false;
  return (await getSiteSettings()).showPlaceholders;
}

/** True on Vercel production (or when PLACEHOLDERS=off), where placeholders never render. */
export function placeholdersForcedOff(env: Record<string, string | undefined> = process.env): boolean {
  return env.VERCEL_ENV === "production" || env.PLACEHOLDERS === "off";
}

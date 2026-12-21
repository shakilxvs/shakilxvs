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
 * the content source; otherwise it is that flag.
 */
export async function getShowPlaceholders(): Promise<boolean> {
  return (await getSiteSettings()).showPlaceholders;
}

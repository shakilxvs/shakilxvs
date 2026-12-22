import { FLAGS } from "@/lib/flags";
import { SITE } from "@/lib/site";
import type { SocialLink } from "@/lib/db/schema";

/** Site-wide settings the public pages read. One row in `site_settings` when the DB is the source. */
export type SiteSettings = {
  showPlaceholders: boolean;
  /** e.g. "one working day". Empty = no promise shown. */
  replyWindow: string;
  contactEmail: string;
  socials: SocialLink[];
  seoTitle: string;
  seoDescription: string;
  /** "Worked with" strip on/off (client_logos). */
  showClientLogos: boolean;
};

/** Seed values: the code flag and the studio facts in src/lib/site.ts. */
export function seedSettings(): SiteSettings {
  return {
    showPlaceholders: FLAGS.showPlaceholders,
    replyWindow: "",
    contactEmail: SITE.email,
    socials: SITE.socials.map((s) => ({ label: s.label, href: s.href })),
    seoTitle: "",
    seoDescription: "",
    showClientLogos: true,
  };
}

import { FLAGS } from "@/lib/flags";
import { SITE } from "@/lib/site";
import { SYSTEM_COPY } from "@/lib/copy/system";
import type { SocialLink } from "@/lib/db/schema";
import { EMPTY_SEO_DEFAULTS, type SeoDefaults } from "./seo";

/** Site-wide settings the public pages read. One row in `site_settings` when the DB is the source. */
export type SiteSettings = {
  showPlaceholders: boolean;
  /** e.g. "one working day". Empty = no promise shown. */
  replyWindow: string;
  contactEmail: string;
  socials: SocialLink[];
  seoTitle: string;
  seoDescription: string;
  /** "Worked with" strip on/off (client_logos). Off until the owner adds real client logos. */
  showClientLogos: boolean;
  /** Heading above that strip. */
  clientLogosTitle: string;
  /** Search and sharing defaults: JSON-LD name/description/sameAs, the site-wide share card. */
  seoDefaults: SeoDefaults;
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
    showClientLogos: false,
    clientLogosTitle: SYSTEM_COPY.clientStripTitle,
    seoDefaults: { ...EMPTY_SEO_DEFAULTS },
  };
}

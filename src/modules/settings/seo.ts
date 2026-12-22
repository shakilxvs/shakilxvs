import { z } from "zod";
import type { ImageRef } from "@/lib/db/schema";
import { SITE } from "@/lib/site";

/**
 * Search and sharing defaults (Admin → Settings → Search and sharing), stored in
 * `site_settings.seo_defaults`. Every field is optional: empty = the built-in value, so stored
 * JSON from any version still reads (missing or invalid fields fall back one by one). Pure.
 */
export type SeoDefaults = {
  /** The studio's name in JSON-LD and the title suffix (" · name"). */
  orgName: string;
  /** The studio's description in JSON-LD (Organization). */
  orgDescription: string;
  /** Extra profiles for JSON-LD `sameAs` (Clutch, Crunchbase…), after the Social links. */
  sameAs: string[];
  /** The site-wide share card's text, for pages without their own share image. */
  shareTitle: string;
  shareKicker: string;
  /** An uploaded share image used instead of the generated card. */
  shareImage: ImageRef | null;
};

/** The built-in card text (also the generated /og.png). */
export const BUILT_IN_SHARE = {
  title: "We build the software your business runs on.",
  kicker: "Product and technology studio",
} as const;

export const EMPTY_SEO_DEFAULTS: SeoDefaults = { orgName: "", orgDescription: "", sameAs: [], shareTitle: "", shareKicker: "", shareImage: null };

const text = (max: number) => z.string().trim().max(max).catch("");
const imageSchema = z
  .object({ path: z.string().min(1).max(400), alt: z.string().max(300).default(""), width: z.number().int().positive(), height: z.number().int().positive() })
  .nullable()
  .catch(null);
const httpsLink = z.string().trim().regex(/^https:\/\/\S+$/).max(400);

/** Stored JSON → SeoDefaults, field by field (lossless: bad fields fall back, good ones stay). */
export function resolveSeoDefaults(stored: unknown): SeoDefaults {
  const o = stored && typeof stored === "object" ? (stored as Record<string, unknown>) : {};
  const links = Array.isArray(o.sameAs) ? o.sameAs.filter((l): l is string => httpsLink.safeParse(l).success).slice(0, 12) : [];
  return {
    orgName: text(80).parse(o.orgName ?? ""),
    orgDescription: text(300).parse(o.orgDescription ?? ""),
    sameAs: links,
    shareTitle: text(90).parse(o.shareTitle ?? ""),
    shareKicker: text(40).parse(o.shareKicker ?? ""),
    shareImage: imageSchema.parse(o.shareImage ?? null),
  };
}

/** What JSON-LD and metadata use: the owner's values, else the studio facts. */
export type SeoOrg = { name: string; description: string; sameAs: string[] };

export function orgFacts(seo: SeoDefaults, opts: { socials?: readonly string[]; seoDescription?: string } = {}): SeoOrg {
  const socials = opts.socials ?? SITE.socials.map((s) => s.href);
  return {
    name: seo.orgName || SITE.name,
    description: seo.orgDescription || opts.seoDescription || SITE.description,
    sameAs: [...new Set([...socials, ...seo.sameAs])],
  };
}

export function shareCardText(seo: SeoDefaults): { title: string; kicker: string } {
  return { title: seo.shareTitle || BUILT_IN_SHARE.title, kicker: seo.shareKicker || BUILT_IN_SHARE.kicker };
}

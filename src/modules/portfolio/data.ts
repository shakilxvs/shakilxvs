import { z } from "zod";

/**
 * Everything a member can set on their portfolio, stored as one JSON document (portfolios.data)
 * and validated here on every save. Client-safe: the hub editor and the public page share it.
 */

export const FONT_KEYS = ["sora", "inter", "manrope", "dm-sans", "space-grotesk", "plus-jakarta", "outfit", "fraunces"] as const;
export const PRESETS = ["lilac", "peach", "sage", "mint", "butter", "rose", "night"] as const;
export const MODES = ["auto", "light", "dark"] as const;
export const SHAPES = ["pill", "rounded", "square"] as const;
export const FILLS = ["soft", "solid", "outline"] as const;
export const CONTACT_KINDS = ["none", "email", "whatsapp", "booking"] as const;
/** The blocks under the name card and bio, in the member's order. */
export const SECTION_KEYS = ["contact", "socials", "links", "work"] as const;
export type SectionKey = (typeof SECTION_KEYS)[number];
export const SECTION_LABELS: Record<SectionKey, string> = {
  contact: "Contact buttons",
  socials: "Social icons",
  links: "Links",
  work: "Selected work",
};

const hex = z
  .string()
  .regex(/^#[0-9a-fA-F]{6}$/, { error: "Use a colour like #E0B0FF." })
  .transform((s) => s.toUpperCase());

/** A Cloudinary image path (after /image/upload/), never a full URL. */
export const imageSchema = z.object({
  path: z.string().regex(/^v\d+\/[A-Za-z0-9/_\-.]+\.(jpg|jpeg|png|webp)$/, { error: "That image isn't one of ours." }),
  width: z.number().int().min(1).max(20000),
  height: z.number().int().min(1).max(20000),
  alt: z.string().trim().max(200).default(""),
});
export type PortfolioImage = z.infer<typeof imageSchema>;

const id = z.string().regex(/^[a-z0-9]{6,16}$/);
const httpsUrl = z
  .string()
  .trim()
  .max(500)
  .refine((s) => /^(https:\/\/|mailto:|tel:)\S+$/.test(s), { error: "Use a full address that starts with https://." });
const isoDate = z.string().datetime({ offset: true }).nullable().default(null);

export const linkSchema = z.object({
  id,
  label: z.string().trim().min(1, { error: "Give every link a title." }).max(80),
  url: httpsUrl,
  thumb: imageSchema.nullable().default(null),
  hidden: z.boolean().default(false),
  /** Scheduled visibility: shown only between these times (either may be empty). */
  startsAt: isoDate,
  endsAt: isoDate,
});
export type PortfolioLink = z.infer<typeof linkSchema>;

export const socialSchema = z.object({ id, url: httpsUrl });

export const featuredSchema = z.discriminatedUnion("kind", [
  z.object({ id, kind: z.literal("project"), slug: z.string().regex(/^[a-z0-9-]{1,120}$/) }),
  z.object({
    id,
    kind: z.literal("custom"),
    title: z.string().trim().min(1, { error: "Give every piece of work a title." }).max(80),
    note: z.string().trim().max(120).default(""),
    url: z.union([httpsUrl, z.literal("")]).default(""),
    image: imageSchema.nullable().default(null),
  }),
]);
export type FeaturedItem = z.infer<typeof featuredSchema>;

export const themeSchema = z.object({
  preset: z.enum(PRESETS).default("lilac"),
  mode: z.enum(MODES).default("auto"),
  /** Custom colours; null = the preset's. */
  panel: hex.nullable().default(null),
  accent: hex.nullable().default(null),
  /** Page background in light mode; null = a tint of the name card colour. */
  background: hex.nullable().default(null),
  font: z.enum(FONT_KEYS).default("sora"),
  shape: z.enum(SHAPES).default("rounded"),
  fill: z.enum(FILLS).default("soft"),
});
export type PortfolioTheme = z.infer<typeof themeSchema>;

export const contactSchema = z
  .object({
    kind: z.enum(CONTACT_KINDS).default("none"),
    value: z.string().trim().max(300).default(""),
    label: z.string().trim().max(40).default(""),
  })
  .superRefine((c, ctx) => {
    if (c.kind === "email" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(c.value)) ctx.addIssue({ code: "custom", message: "Add a valid email address." });
    if (c.kind === "whatsapp" && !/^\+?[0-9 ()-]{7,20}$/.test(c.value)) ctx.addIssue({ code: "custom", message: "Add a WhatsApp number with its country code, like +8801…" });
    if (c.kind === "booking" && !/^https:\/\/\S{4,}$/.test(c.value)) ctx.addIssue({ code: "custom", message: "Add your booking page address, starting with https://." });
  });

export type PortfolioSection = { key: SectionKey; hidden: boolean };

/** Every section exactly once: the saved order first, then any missing ones in the default order. */
export function normalizeSections(list: { key: SectionKey; hidden?: boolean }[]): PortfolioSection[] {
  const seen = new Set<SectionKey>();
  const out: PortfolioSection[] = [];
  for (const x of list) {
    if (seen.has(x.key)) continue;
    seen.add(x.key);
    out.push({ key: x.key, hidden: Boolean(x.hidden) });
  }
  for (const key of SECTION_KEYS) if (!seen.has(key)) out.push({ key, hidden: false });
  return out;
}

const sectionsSchema = z
  .array(z.object({ key: z.enum(SECTION_KEYS), hidden: z.boolean().default(false) }))
  .max(SECTION_KEYS.length * 2)
  .default([])
  .transform(normalizeSections);

export const portfolioDataSchema = z.object({
  name: z.string().trim().min(1, { error: "Add your name." }).max(80),
  title: z.string().trim().max(80).default(""),
  bio: z.string().trim().max(280, { error: "Keep the bio under 280 characters." }).default(""),
  location: z.string().trim().max(60).default(""),
  avatar: imageSchema.nullable().default(null),
  cover: imageSchema.nullable().default(null),
  links: z.array(linkSchema).max(50, { error: "Up to 50 links." }).default([]),
  socials: z.array(socialSchema).max(12, { error: "Up to 12 social profiles." }).default([]),
  featured: z.array(featuredSchema).max(8, { error: "Up to 8 pieces of work." }).default([]),
  contact: contactSchema.default({ kind: "none", value: "", label: "" }),
  vcard: z.boolean().default(true),
  /** A "Studio profile" link to /team/<handle> when the member is listed there. */
  teamLink: z.boolean().default(true),
  /** Skills, technologies, experience and projects from the approved team profile. */
  showProfile: z.boolean().default(true),
  theme: themeSchema.default(themeSchema.parse({})),
  /** Order and visibility of the blocks below the bio. */
  sections: sectionsSchema,
  seo: z
    .object({ title: z.string().trim().max(70).default(""), description: z.string().trim().max(160).default("") })
    .default({ title: "", description: "" }),
});
export type PortfolioData = z.infer<typeof portfolioDataSchema>;

/** A short random id for list items (links, socials, work). */
export function newItemId(): string {
  const a = new Uint8Array(6);
  crypto.getRandomValues(a);
  return Array.from(a, (b) => (b % 36).toString(36)).join("") + Date.now().toString(36).slice(-4);
}

/** Links a visitor sees right now: not hidden, and inside their schedule. */
export function visibleLinks(links: PortfolioLink[], now: Date = new Date()): PortfolioLink[] {
  const t = now.getTime();
  return links.filter(
    (l) => !l.hidden && (!l.startsAt || Date.parse(l.startsAt) <= t) && (!l.endsAt || Date.parse(l.endsAt) > t),
  );
}

/** Where the contact button goes. */
export function contactHref(c: PortfolioData["contact"]): string | null {
  if (c.kind === "email" && c.value) return `mailto:${c.value}`;
  if (c.kind === "whatsapp" && c.value) return `https://wa.me/${c.value.replace(/[^0-9]/g, "")}`;
  if (c.kind === "booking" && c.value) return c.value;
  return null;
}

export function contactLabel(c: PortfolioData["contact"]): string {
  if (c.label) return c.label;
  return c.kind === "email" ? "Email me" : c.kind === "whatsapp" ? "Message on WhatsApp" : c.kind === "booking" ? "Book a call" : "";
}

/** Every image path a document refers to (the save action checks each one is allowed). */
export function imagePaths(d: PortfolioData): string[] {
  const out: string[] = [];
  if (d.avatar) out.push(d.avatar.path);
  if (d.cover) out.push(d.cover.path);
  for (const l of d.links) if (l.thumb) out.push(l.thumb.path);
  for (const f of d.featured) if (f.kind === "custom" && f.image) out.push(f.image.path);
  return out;
}

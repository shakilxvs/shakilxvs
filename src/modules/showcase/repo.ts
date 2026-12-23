import { and, asc, eq, sql } from "drizzle-orm";
import type { Db } from "@/lib/db";
import { clientLogos, siteSettings, testimonials } from "@/lib/db/schema";
import type { ClientMark, Testimonial } from "./types";

export function markToRow(m: ClientMark, i: number) {
  return { name: m.name, logo: m.logo, href: m.href, visible: true, sortOrder: i + 1 };
}

/**
 * A mark the owner added: not one of the fictional sample logos (stored under samples/ in
 * Cloudinary, see src/modules/media/samples.ts). Those never reach the wall, even if shown.
 */
export const ownerMark = sql`coalesce(${clientLogos.logo} ->> 'path', '') !~ '^(v[0-9]+/)?samples/'`;

/** Visible marks the owner added, in order, or [] when the strip is switched off in Settings. */
export async function dbListClientMarks(db: Db): Promise<ClientMark[]> {
  const [s] = await db.select({ on: siteSettings.showClientLogos }).from(siteSettings).where(eq(siteSettings.id, 1)).limit(1);
  if (s && !s.on) return [];
  const rows = await db
    .select()
    .from(clientLogos)
    .where(and(eq(clientLogos.visible, true), ownerMark))
    .orderBy(asc(clientLogos.sortOrder), asc(clientLogos.name));
  return rows.map((r) => ({ name: r.name, logo: r.logo ?? null, href: r.href }));
}

/**
 * Published, approved testimonials, featured first. Private fields (contact email, source)
 * never leave here; a pending one (sent in, not approved) is never listed.
 */
export async function dbListTestimonials(db: Db): Promise<Testimonial[]> {
  const rows = await db
    .select()
    .from(testimonials)
    // Never one a client sent as private feedback, even if it was somehow published.
    .where(and(eq(testimonials.status, "published"), eq(testimonials.pending, false), eq(testimonials.publicConsent, true)))
    .orderBy(asc(testimonials.sortOrder), asc(testimonials.createdAt));
  return rows
    .sort((a, b) => Number(b.featured) - Number(a.featured))
    .map((r) => ({
      id: r.id,
      quote: r.quote,
      name: r.name,
      role: r.role,
      company: r.company,
      country: r.country,
      project: r.project,
      rating: r.rating,
      verified: r.verified,
      featured: r.featured,
      photo: r.photo ?? null,
      logo: r.logo ?? null,
      sourceUrl: r.sourceUrl,
    }));
}

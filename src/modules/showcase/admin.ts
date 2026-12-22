import "server-only";
import { asc, eq } from "drizzle-orm";
import type { Db } from "@/lib/db";
import { clientLogos, siteSettings, testimonials } from "@/lib/db/schema";
import { reviewClients } from "@/modules/reviews/requests";

export function adminListLogos(db: Db) {
  return db.select().from(clientLogos).orderBy(asc(clientLogos.sortOrder), asc(clientLogos.name));
}

export async function adminGetLogo(db: Db, id: string) {
  const [row] = await db.select().from(clientLogos).where(eq(clientLogos.id, id)).limit(1);
  return row ?? null;
}

export function adminListTestimonials(db: Db) {
  return db.select().from(testimonials).orderBy(asc(testimonials.sortOrder), asc(testimonials.createdAt));
}

/** The request link's secret, "" when the link is off. */
export async function adminGetTestimonialLink(db: Db): Promise<string> {
  const [s] = await db.select({ token: siteSettings.testimonialLink }).from(siteSettings).where(eq(siteSettings.id, 1)).limit(1);
  return s?.token ?? "";
}

/** Rows for the testimonials manager: everything the owner edits, no audit columns. */
export async function adminTestimonialRows(db: Db) {
  const [rows, fromClients] = await Promise.all([adminListTestimonials(db), reviewClients(db)]);
  return rows.map((r) => ({
    id: r.id,
    quote: r.quote,
    name: r.name,
    role: r.role,
    company: r.company,
    country: r.country,
    project: r.project,
    rating: r.rating,
    photo: r.photo ?? null,
    logo: r.logo ?? null,
    sourceUrl: r.sourceUrl,
    featured: r.featured,
    status: r.status,
    pending: r.pending,
    contactEmail: r.contactEmail ?? "",
    /** False: a client sent it as private feedback; it can't be published. */
    publicConsent: r.publicConsent,
    /** The client record it came from (a review asked for from Admin → Clients, or left in the portal). */
    client: fromClients.get(r.id) ?? null,
    givenAt: r.givenAt?.toISOString() ?? null,
  }));
}

export type TestimonialRow = Awaited<ReturnType<typeof adminTestimonialRows>>[number];

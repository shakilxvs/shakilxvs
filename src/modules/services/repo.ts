import { and, asc, eq } from "drizzle-orm";
import type { Db } from "@/lib/db";
import { services } from "@/lib/db/schema";
import type { Pastel, Practice } from "./content";

export type ServiceRow = typeof services.$inferSelect;
export type ServiceInsert = typeof services.$inferInsert;

export function rowToPractice(r: ServiceRow): Practice {
  return {
    slug: r.slug,
    name: r.name,
    pastel: Math.min(6, Math.max(1, r.pastel)) as Pastel,
    short: r.short,
    headline: r.headline,
    lead: r.lead,
    includes: r.includes ?? [],
    deliverables: r.deliverables ?? [],
    tools: r.tools ?? [],
    serviceTypes: r.serviceTypes ?? [],
    category: r.category,
    image: r.image ?? null,
    faqs: r.faqs ?? [],
    relatedProjects: r.relatedProjects ?? [],
    order: r.sortOrder,
    ...(r.seo ? { seo: r.seo } : {}),
  };
}

export function practiceToRow(p: Practice): ServiceInsert {
  return {
    slug: p.slug,
    name: p.name,
    pastel: p.pastel,
    short: p.short,
    headline: p.headline,
    lead: p.lead,
    includes: p.includes,
    deliverables: p.deliverables,
    tools: p.tools,
    serviceTypes: p.serviceTypes,
    category: p.category,
    image: p.image,
    faqs: p.faqs,
    relatedProjects: p.relatedProjects,
    sortOrder: p.order,
    status: "published",
    publishedAt: new Date(),
  };
}

/** Published practices in display order. */
export async function dbListPractices(db: Db): Promise<Practice[]> {
  const rows = await db
    .select()
    .from(services)
    .where(eq(services.status, "published"))
    .orderBy(asc(services.sortOrder), asc(services.name));
  return rows.map(rowToPractice);
}

export async function dbGetPractice(db: Db, slug: string): Promise<Practice | null> {
  const [row] = await db
    .select()
    .from(services)
    .where(and(eq(services.slug, slug), eq(services.status, "published")))
    .limit(1);
  return row ? rowToPractice(row) : null;
}

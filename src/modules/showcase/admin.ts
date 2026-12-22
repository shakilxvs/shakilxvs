import "server-only";
import { asc, eq } from "drizzle-orm";
import type { Db } from "@/lib/db";
import { clientLogos, testimonials } from "@/lib/db/schema";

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

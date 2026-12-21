import { asc, eq } from "drizzle-orm";
import type { Db } from "@/lib/db";
import { people } from "@/lib/db/schema";
import type { Person } from "./types";

export type PersonRow = typeof people.$inferSelect;
export type PersonInsert = typeof people.$inferInsert;

/** A person as the public site sees them, plus where they may appear. */
export type PublicPerson = Person & { listed: boolean };

export function rowToPerson(r: PersonRow): PublicPerson {
  return {
    handle: r.handle,
    name: r.name,
    role: r.role,
    discipline: r.discipline,
    location: r.location,
    bio: r.bio,
    bioIsDraft: r.bioIsDraft,
    focus: r.focus ?? [],
    ...(r.focusIsDraft ? { focusIsDraft: true } : {}),
    ...(r.photo ? { photo: r.photo } : {}),
    socials: r.socials ?? [],
    ...(r.isFounder ? { isFounder: true } : {}),
    ...(r.placeholder ? { placeholder: true } : {}),
    order: r.sortOrder,
    listed: r.visibility === "public",
  };
}

export function personToRow(p: Person): PersonInsert {
  return {
    handle: p.handle,
    name: p.name,
    role: p.role,
    discipline: p.discipline,
    location: p.location,
    bio: p.bio,
    bioIsDraft: p.bioIsDraft,
    focus: p.focus,
    focusIsDraft: Boolean(p.focusIsDraft),
    photo: p.photo ?? null,
    socials: p.socials,
    isFounder: Boolean(p.isFounder),
    placeholder: Boolean(p.placeholder),
    visibility: "public",
    status: "active",
    sortOrder: p.order,
  };
}

/**
 * Active people who may appear on the site: `public` (listed and with a profile page) and
 * `unlisted` (profile page only). Former and hidden people never appear.
 */
export async function dbListPeople(db: Db): Promise<PublicPerson[]> {
  const rows = await db
    .select()
    .from(people)
    .where(eq(people.status, "active"))
    .orderBy(asc(people.sortOrder), asc(people.name));
  return rows.filter((r) => r.visibility !== "hidden").map(rowToPerson);
}

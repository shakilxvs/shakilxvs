import { and, asc, eq, inArray, isNull, or } from "drizzle-orm";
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
    skills: r.skills ?? [],
    technologies: r.technologies ?? [],
    experience: r.experience ?? [],
    projects: r.projects ?? [],
    socials: r.socials ?? [],
    ...(r.isFounder ? { isFounder: true } : {}),
    ...(r.sample ? { sample: true } : {}),
    ...(r.status === "former" ? { alumni: true } : {}),
    order: r.sortOrder,
    listed: (r.status === "active" || r.status === "on_leave") && r.visibility === "public" && !r.suspendedAt,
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
    skills: p.skills ?? [],
    technologies: p.technologies ?? [],
    experience: p.experience ?? [],
    projects: p.projects ?? [],
    socials: p.socials,
    isFounder: Boolean(p.isFounder),
    sample: Boolean(p.sample),
    visibility: "public",
    status: "active",
    sortOrder: p.order,
  };
}

/**
 * People who may appear on the site:
 * - active or on leave, and `public` (listed, with a profile page) or `unlisted` (profile page only);
 * - former members marked alumni, whose profile page stays up with an Alumni marker (never listed).
 * Invited, pending (not yet approved), suspended, archived, `team` (hub only), `hidden` and other
 * former people never appear, nor do the retired "[Team member]" slots (`placeholder`).
 */
export async function dbListPeople(db: Db): Promise<PublicPerson[]> {
  const rows = await db
    .select()
    .from(people)
    .where(
      and(
        inArray(people.visibility, ["public", "unlisted"]),
        eq(people.placeholder, false),
        isNull(people.suspendedAt),
        or(inArray(people.status, ["active", "on_leave"]), and(eq(people.status, "former"), eq(people.alumni, true))),
      ),
    )
    .orderBy(asc(people.sortOrder), asc(people.name));
  return rows.map(rowToPerson);
}

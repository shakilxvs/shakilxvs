import "server-only";
import { desc, eq, isNotNull, isNull } from "drizzle-orm";
import type { Db } from "@/lib/db";
import { announcements, people, type PendingProfile } from "@/lib/db/schema";

export type MemberRow = typeof people.$inferSelect;

/** The signed-in member's profile row (linked by user id), or null. */
export async function getMemberProfile(db: Db, userId: string): Promise<MemberRow | null> {
  const [row] = await db.select().from(people).where(eq(people.userId, userId)).limit(1);
  return row ?? null;
}

/** What the editor shows: the member's draft if there is one, else the live profile. */
export function editableProfile(p: MemberRow): Required<PendingProfile> {
  const live = { skills: p.skills ?? [], technologies: p.technologies ?? [], experience: p.experience ?? [], projects: p.projects ?? [] };
  // A draft saved before skills, technologies, experience and projects existed keeps the live ones.
  if (p.pendingProfile) return { ...live, ...p.pendingProfile };
  return {
    name: p.name,
    handle: p.handle,
    role: p.role,
    location: p.location,
    bio: p.bio,
    focus: p.focus ?? [],
    ...live,
    socials: p.socials ?? [],
    photo: p.photo ?? null,
    visibility: p.visibility === "public" || p.visibility === "team" ? p.visibility : "public",
  };
}

export type ChecklistItem = { label: string; done: boolean; core?: boolean };

/** Profile completeness (the hub's ring and list). Derived from the draft or live profile. */
export function profileChecklist(d: PendingProfile): ChecklistItem[] {
  return [
    { label: "Name and role", done: Boolean(d.name && d.role), core: true },
    { label: "Photo", done: Boolean(d.photo) },
    { label: "Short bio", done: d.bio.trim().length >= 40, core: true },
    { label: "Skills", done: d.focus.length + (d.skills?.length ?? 0) >= 2, core: true },
    { label: "Technologies", done: (d.technologies?.length ?? 0) >= 1 },
    { label: "Experience", done: (d.experience?.length ?? 0) >= 1 },
    { label: "Links", done: d.socials.length >= 1 },
    { label: "Location", done: Boolean(d.location) },
  ];
}

/** Onboarding steps, all derived from real state (nothing is ticked by hand). */
export function onboarding(p: MemberRow | null): ChecklistItem[] {
  return [
    { label: "Accept the invite and set a password", done: true },
    // The essentials (name, bio, skills); photo, links and location make it better but are optional.
    { label: "Fill in your profile", done: Boolean(p && profileChecklist(editableProfile(p)).every((i) => !i.core || i.done)) },
    { label: "Send your profile for approval", done: Boolean(p && (p.pendingAt || p.approvedAt)) },
    { label: "Profile approved", done: Boolean(p?.approvedAt) },
  ];
}

/** Current announcements, newest first. */
/** Archived announcements, newest first (admin only: restore or delete). */
export async function listArchivedAnnouncements(db: Db, max = 50) {
  return db.select().from(announcements).where(isNotNull(announcements.archivedAt)).orderBy(desc(announcements.archivedAt)).limit(max);
}

export async function listAnnouncements(db: Db, max = 10) {
  return db.select().from(announcements).where(isNull(announcements.archivedAt)).orderBy(desc(announcements.publishedAt)).limit(max);
}

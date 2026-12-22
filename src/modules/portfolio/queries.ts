import "server-only";
import { and, desc, eq, gte, inArray, isNull, ne, or, sql } from "drizzle-orm";
import { unstable_cache } from "next/cache";
import { getUserRoles } from "@/lib/auth/queries";
import type { Db } from "@/lib/db";
import { getDb } from "@/lib/db";
import { people, users, type ExperienceEntry, type ProfileProject } from "@/lib/db/schema";
import { PRODUCTION_ORIGIN } from "@/lib/site-url";
import { CONTENT_TAGS, contentCacheScope, contentFromDb } from "@/modules/content/source";
import { listFeaturedProjects, listProjects, type Project } from "@/modules/projects";
import { PORTFOLIO_TAG, portfolioTag } from "./cache";
import { portfolioDataSchema, type PortfolioData } from "./data";
import { portfolios, portfolioStats } from "./db-schema";
import { normalizeUsername, checkUsername } from "./username";

export type PortfolioRow = typeof portfolios.$inferSelect;

/** A featured project, resolved from the studio's case studies. */
export type FeaturedProject = { slug: string; title: string; summary: string; image: Project["image"] };

/** The approved team profile's extras, ready to show (work items resolved to their case study). */
export type PortfolioProfile = {
  skills: string[];
  technologies: string[];
  experience: ExperienceEntry[];
  projects: { key: string; title: string; note: string; year: string; workSlug: string | null; url: string | null }[];
};

/** The profile block for a portfolio: null when there is nothing to show. Unknown work slugs are dropped. */
export function portfolioProfile(
  row: { skills: string[]; technologies: string[]; experience: ExperienceEntry[]; projects: ProfileProject[] },
  work: readonly FeaturedProject[],
): PortfolioProfile | null {
  const bySlug = new Map(work.map((p) => [p.slug, p]));
  const projects = row.projects.flatMap((p, i): PortfolioProfile["projects"] => {
    if (p.kind === "work") {
      const w = bySlug.get(p.slug);
      return w ? [{ key: `w:${w.slug}`, title: w.title, note: w.summary, year: "", workSlug: w.slug, url: null }] : [];
    }
    return [{ key: `f:${i}`, title: p.title, note: p.summary, year: p.year, workSlug: null, url: p.url || null }];
  });
  const out = { skills: row.skills, technologies: row.technologies, experience: row.experience, projects };
  return out.skills.length || out.technologies.length || out.experience.length || out.projects.length ? out : null;
}

/** True when the person is on the Team page (active, public or unlisted). */
export function listedOnTeam(p: { status: string | null; visibility: string | null }): boolean {
  return p.status === "active" && (p.visibility === "public" || p.visibility === "unlisted");
}

export type PublicPortfolio = {
  username: string;
  data: PortfolioData;
  /** /team/<handle> when the member is listed there and wants the link. */
  teamHandle: string | null;
  projects: Record<string, FeaturedProject>;
  /** From the team profile, when the member is listed there and shows it. */
  profile: PortfolioProfile | null;
  updatedAt: string;
};

/** The case studies a member can feature (all published ones). */
export async function featurableProjects(): Promise<FeaturedProject[]> {
  return (await listProjects()).map((p) => ({ slug: p.slug, title: p.title, summary: p.summary, image: p.image }));
}

async function loadPublic(db: Db, username: string): Promise<PublicPortfolio | null> {
  const [row] = await db
    .select({
      p: portfolios,
      handle: people.handle,
      visibility: people.visibility,
      status: people.status,
      skills: people.skills,
      technologies: people.technologies,
      experience: people.experience,
      profileProjects: people.projects,
    })
    .from(portfolios)
    .leftJoin(people, eq(people.id, portfolios.personId))
    .where(and(eq(portfolios.username, username), eq(portfolios.published, true), isNull(portfolios.disabledAt)))
    .limit(1);
  if (!row) return loadStaffDefault(db, username);
  const parsed = portfolioDataSchema.safeParse(row.p.data);
  if (!parsed.success) return null;
  const data = parsed.data;
  const listed = Boolean(row.handle) && listedOnTeam(row);
  const extras = { skills: row.skills ?? [], technologies: row.technologies ?? [], experience: row.experience ?? [], projects: row.profileProjects ?? [] };
  const { projects, profile } = await resolveFeatured(data, listed && data.showProfile ? extras : null);
  return {
    username: row.p.username,
    data,
    teamHandle: data.teamLink && listed ? row.handle : null,
    projects,
    profile,
    updatedAt: row.p.updatedAt.toISOString(),
  };
}

/** The featured case studies, and the team profile block when it shows (one read of the case studies). */
async function resolveFeatured(
  data: PortfolioData,
  extras: Parameters<typeof portfolioProfile>[0] | null,
): Promise<{ projects: Record<string, FeaturedProject>; profile: PortfolioProfile | null }> {
  const wanted = new Set(data.featured.flatMap((f) => (f.kind === "project" ? [f.slug] : [])));
  const work = wanted.size || extras?.projects.some((p) => p.kind === "work") ? await featurableProjects() : [];
  const projects: Record<string, FeaturedProject> = {};
  for (const p of work) if (wanted.has(p.slug)) projects[p.slug] = p;
  return { projects, profile: extras ? portfolioProfile(extras, work) : null };
}

/** The owner's page before they save one: built from their team profile, live at <handle>. */
async function loadStaffDefault(db: Db, username: string): Promise<PublicPortfolio | null> {
  const person = await staffPersonWithoutPage(db, username);
  if (!person) return null;
  const data = await staffDefaultData(person);
  const { projects, profile } = await resolveFeatured(data, data.showProfile ? person : null);
  return {
    username,
    data,
    teamHandle: data.teamLink ? person.handle : null,
    projects,
    profile,
    updatedAt: person.updatedAt.toISOString(),
  };
}

/** A published, enabled portfolio for the public page (cached; saves revalidate its tag). */
export async function getPublicPortfolio(username: string): Promise<PublicPortfolio | null> {
  const name = normalizeUsername(username);
  if (name !== username || !checkUsername(name).ok || !contentFromDb()) return null;
  try {
    const cached = unstable_cache(() => loadPublic(getDb(), name), [contentCacheScope(), "portfolio", name], {
      // The people and projects tags: the approved profile (skills, experience…) shows here too.
      tags: [PORTFOLIO_TAG, portfolioTag(name), CONTENT_TAGS.people, CONTENT_TAGS.projects],
      // A default page follows the team profile; saved pages are revalidated on save.
      revalidate: 300,
    });
    return await cached();
  } catch (err) {
    console.error(JSON.stringify({ event: "portfolio.read_failed", error: (err as Error).message }));
    return null;
  }
}

/** The live portfolio of a team profile, for the /team/<handle> page's link. */
export async function getPortfolioForHandle(handle: string): Promise<string | null> {
  if (!contentFromDb()) return null;
  try {
    const cached = unstable_cache(
      async () => {
        const [row] = await getDb()
          .select({ username: portfolios.username })
          .from(portfolios)
          .innerJoin(people, eq(people.id, portfolios.personId))
          .where(and(eq(people.handle, handle), eq(portfolios.published, true), isNull(portfolios.disabledAt)))
          .limit(1);
        if (row) return row.username;
        return (await staffPersonWithoutPage(getDb(), handle)) ? handle : null;
      },
      [contentCacheScope(), "portfolio-for", handle],
      { tags: [PORTFOLIO_TAG], revalidate: 300 },
    );
    return await cached();
  } catch {
    return null;
  }
}

export async function getMyPortfolio(db: Db, userId: string): Promise<PortfolioRow | null> {
  const [row] = await db.select().from(portfolios).where(eq(portfolios.userId, userId)).limit(1);
  return row ?? null;
}

/** True when another portfolio already has this username. */
export async function usernameTaken(db: Db, username: string, exceptId?: string): Promise<boolean> {
  const [row] = await db
    .select({ id: portfolios.id })
    .from(portfolios)
    .where(exceptId ? and(eq(portfolios.username, username), ne(portfolios.id, exceptId)) : eq(portfolios.username, username))
    .limit(1);
  return Boolean(row);
}

export type PersonLite = {
  id: string;
  userId: string | null;
  handle: string;
  name: string;
  role: string;
  location: string;
  bio: string;
  photo: { path: string; alt: string; width: number; height: number } | null;
  socials: { label: string; href: string }[];
  isFounder: boolean;
  updatedAt: Date;
  status: string;
  visibility: string;
  skills: string[];
  technologies: string[];
  experience: ExperienceEntry[];
  projects: ProfileProject[];
};

const PERSON_COLS = {
  id: people.id,
  userId: people.userId,
  handle: people.handle,
  name: people.name,
  role: people.role,
  location: people.location,
  bio: people.bio,
  photo: people.photo,
  socials: people.socials,
  isFounder: people.isFounder,
  updatedAt: people.updatedAt,
  status: people.status,
  visibility: people.visibility,
  skills: people.skills,
  technologies: people.technologies,
  experience: people.experience,
  projects: people.projects,
};

/** The member's team profile row, linked by account. */
export async function getPersonForUser(db: Db, userId: string): Promise<PersonLite | null> {
  const [row] = await db.select(PERSON_COLS).from(people).where(eq(people.userId, userId)).limit(1);
  return row ?? null;
}

/**
 * The team profile a hub member edits their page from. The owner's founder profile is often not
 * linked to their account, so an admin with no linked profile gets the founder's, unless another
 * account's page already uses it.
 */
export async function getPersonForMember(db: Db, userId: string, isAdmin: boolean): Promise<PersonLite | null> {
  const linked = await getPersonForUser(db, userId);
  if (linked || !isAdmin) return linked;
  const [founder] = await db
    .select(PERSON_COLS)
    .from(people)
    .where(and(eq(people.isFounder, true), isNull(people.userId)))
    .limit(1);
  if (!founder) return null;
  const [other] = await db
    .select({ id: portfolios.id })
    .from(portfolios)
    .where(and(eq(portfolios.personId, founder.id), ne(portfolios.userId, userId)))
    .limit(1);
  return other ? null : founder;
}

/**
 * A team profile whose page is live by default: the founder, or a member whose account is an
 * admin, listed on the site, with no saved page of their own (a saved page wins, published or
 * not) and no one else holding the name.
 */
export async function staffPersonWithoutPage(db: Db, handle: string): Promise<PersonLite | null> {
  if (!checkUsername(handle).ok) return null;
  const [p] = await db
    .select(PERSON_COLS)
    .from(people)
    .where(
      and(
        eq(people.handle, handle),
        eq(people.status, "active"),
        inArray(people.visibility, ["public", "unlisted"]),
        isNull(people.suspendedAt),
        eq(people.sample, false),
        eq(people.placeholder, false),
      ),
    )
    .limit(1);
  if (!p) return null;
  if (!p.isFounder && !(p.userId && (await getUserRoles(db, p.userId)).includes("admin"))) return null;
  const [saved] = await db
    .select({ id: portfolios.id })
    .from(portfolios)
    .where(
      or(
        eq(portfolios.username, handle),
        eq(portfolios.personId, p.id),
        ...(p.userId ? [eq(portfolios.userId, p.userId)] : []),
      ),
    )
    .limit(1);
  return saved ? null : p;
}

/** The owner's starting page: their team profile, the studio links and (founder) featured work. */
export async function staffDefaultData(person: PersonLite): Promise<PortfolioData> {
  const base = starterPortfolio(person.name, person);
  const featured = person.isFounder ? (await listFeaturedProjects(3)).map((p, i) => ({ id: `defwork${i}`, kind: "project" as const, slug: p.slug })) : [];
  return portfolioDataSchema.parse({
    ...base,
    links: [
      { id: "deflink0", label: "Studio website", url: PRODUCTION_ORIGIN },
      { id: "deflink1", label: "Start a project", url: `${PRODUCTION_ORIGIN}/contact` },
    ],
    featured,
  });
}

/** A first draft from the team profile (or just the account name), never saved until the member saves. */
export function starterPortfolio(name: string, person: PersonLite | null): PortfolioData {
  const id = (i: number) => `start${i}x`.padEnd(6, "0");
  return portfolioDataSchema.parse({
    name: person?.name || name || "Your name",
    title: person?.role ?? "",
    bio: (person?.bio ?? "").slice(0, 280),
    location: person?.location ?? "",
    avatar: person?.photo && /\.(jpg|jpeg|png|webp)$/.test(person.photo.path) ? { ...person.photo, alt: person.photo.alt || person.name } : null,
    socials: (person?.socials ?? []).filter((s) => s.href.startsWith("https://")).slice(0, 12).map((s, i) => ({ id: id(i), url: s.href })),
  });
}

/** A username to suggest: the team handle (or name), made valid and free. */
export async function suggestUsername(db: Db, base: string): Promise<string> {
  let root = normalizeUsername(base).replace(/^[^a-z]+/, "");
  if (root.length < 3) root = `${root}team`.slice(0, 30);
  if (!checkUsername(root).ok) root = `${root.slice(0, 24)}-site`;
  for (let i = 0; i < 20; i++) {
    const name = i === 0 ? root : `${root.slice(0, 27)}-${i + 1}`;
    if (checkUsername(name).ok && !(await usernameTaken(db, name))) return name;
  }
  return `${root.slice(0, 20)}-${Date.now().toString(36).slice(-6)}`;
}

export type StatsSummary = {
  views: number;
  clicks: number;
  /** Last `days` days, oldest first. */
  daily: { day: string; views: number; clicks: number }[];
  /** Click counts by link id. */
  byLink: Record<string, number>;
};

export function dayKey(d: Date): string {
  return d.toISOString().slice(0, 10);
}

export async function statsSummary(db: Db, portfolioId: string, days = 30, now = new Date()): Promise<StatsSummary> {
  const from = new Date(now.getTime() - (days - 1) * 86_400_000);
  const rows = await db
    .select({ day: portfolioStats.day, kind: portfolioStats.kind, target: portfolioStats.target, count: portfolioStats.count })
    .from(portfolioStats)
    .where(and(eq(portfolioStats.portfolioId, portfolioId), gte(portfolioStats.day, dayKey(from))));
  const daily = Array.from({ length: days }, (_, i) => ({ day: dayKey(new Date(from.getTime() + i * 86_400_000)), views: 0, clicks: 0 }));
  const index = new Map(daily.map((d, i) => [d.day, i]));
  const byLink: Record<string, number> = {};
  let views = 0;
  let clicks = 0;
  for (const r of rows) {
    const i = index.get(r.day);
    if (i === undefined) continue;
    if (r.kind === "view") {
      daily[i].views += r.count;
      views += r.count;
    } else if (r.kind === "click") {
      daily[i].clicks += r.count;
      clicks += r.count;
      byLink[r.target] = (byLink[r.target] ?? 0) + r.count;
    }
  }
  return { views, clicks, daily, byLink };
}

/** Adds one to a day's count (upsert). */
export async function bumpStat(db: Db, portfolioId: string, kind: "view" | "click", target = "", now = new Date()) {
  await db
    .insert(portfolioStats)
    .values({ portfolioId, day: dayKey(now), kind, target, count: 1 })
    .onConflictDoUpdate({
      target: [portfolioStats.portfolioId, portfolioStats.day, portfolioStats.kind, portfolioStats.target],
      set: { count: sql`${portfolioStats.count} + 1` },
    });
}

/** Every portfolio with its owner and 30-day views, for the admin list. */
export async function listPortfoliosForAdmin(db: Db, now = new Date()) {
  const from = dayKey(new Date(now.getTime() - 29 * 86_400_000));
  const views = db
    .select({ id: portfolioStats.portfolioId, n: sql<number>`sum(${portfolioStats.count})::int`.as("n") })
    .from(portfolioStats)
    .where(and(eq(portfolioStats.kind, "view"), gte(portfolioStats.day, from)))
    .groupBy(portfolioStats.portfolioId)
    .as("v");
  return db
    .select({
      id: portfolios.id,
      username: portfolios.username,
      name: sql<string>`${portfolios.data}->>'name'`,
      email: users.email,
      published: portfolios.published,
      disabledAt: portfolios.disabledAt,
      disabledReason: portfolios.disabledReason,
      updatedAt: portfolios.updatedAt,
      views: sql<number>`coalesce(${views.n}, 0)`,
    })
    .from(portfolios)
    .innerJoin(users, eq(users.id, portfolios.userId))
    .leftJoin(views, eq(views.id, portfolios.id))
    .orderBy(desc(portfolios.updatedAt));
}

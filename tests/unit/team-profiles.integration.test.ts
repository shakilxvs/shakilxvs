import { readFileSync } from "node:fs";
import path from "node:path";
import { eq } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createAuth, type Auth } from "@/lib/auth/config";
import { createPgliteDb, type Db } from "@/lib/db/client";
import { migratePglite } from "@/lib/db/migrate";
import { emailCopy, pageSections, pages, people, roles, users } from "@/lib/db/schema";
import type { PGlite } from "@electric-sql/pglite";
import type { FeaturedProject } from "@/modules/portfolio/queries";

// Team profiles (audit rows F4, K3, E2) on in-memory Postgres: a member sends skills, technologies,
// experience and projects; the owner approves them; the profile emails go to the member and the
// admins with the wording the owner set in Email → Templates. Also the 0033 data step that adds the
// home page's team section. Only the session lookup, Next's request/cache APIs and the mail
// transport are stubbed.
const state = vi.hoisted(() => {
  process.env.ADMIN_EMAILS = "owner@example.com";
  return {
    session: null as null | { user: { id: string; email: string; name: string; twoFactorEnabled: boolean }; session: { createdAt: Date } },
    emails: [] as { template: string; to: string; props: Record<string, unknown>; subject: string; html: string }[],
  };
});

class RedirectError extends Error {
  constructor(public url: string) {
    super(`REDIRECT ${url}`);
  }
}

vi.mock("next/headers", () => ({ headers: async () => new Headers({ "user-agent": "vitest" }) }));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new RedirectError(url);
  },
  notFound: () => {
    throw new Error("NOT_FOUND");
  },
}));
vi.mock("next/cache", () => ({
  updateTag: () => undefined,
  revalidateTag: () => undefined,
  revalidatePath: () => undefined,
  unstable_cache: (fn: () => unknown) => fn,
}));
vi.mock("@/lib/auth", () => ({ getAuth: () => ({ api: { getSession: async () => state.session } }) }));
vi.mock("@/modules/email", async (importOriginal) => {
  const real = await importOriginal<typeof import("@/modules/email")>();
  return {
    ...real,
    // Rendered with the saved wording, as the sender does, then recorded; never sent.
    sendEmail: async (input: { template: string; to: string; props: Record<string, unknown> }) => {
      const [{ listEmailCopy }, { renderTemplate }, { setEmailCopy }, { getDb }] = await Promise.all([
        import("@/modules/email/copy-store"),
        import("@/modules/email/templates"),
        import("../../emails/_components/copy"),
        import("@/lib/db"),
      ]);
      setEmailCopy(await listEmailCopy(getDb()));
      const r = await renderTemplate(input.template as never, input.props as never);
      setEmailCopy(undefined);
      state.emails.push({ ...input, subject: r.subject, html: r.html });
      return { status: "sent" };
    },
  };
});

const { setDb } = await import("@/lib/db");
const { approveProfile } = await import("@/modules/people/team-actions");
const { saveMyProfile } = await import("@/modules/people/hub-actions");
const { saveEmailText } = await import("@/modules/email/text-actions");
const { inviteTeamMember } = await import("@/modules/people/lifecycle");
const { acceptInvite } = await import("@/modules/people/invites");
const { portfolioProfile } = await import("@/modules/portfolio/queries");

let db: Db;
let auth: Auth;
let ownerId: string;
let userId: string;
let personId: string;
const IDLE = { status: "idle" } as const;
const ADMINS = ["owner@example.com"];

function form(fields: Record<string, string>) {
  const fd = new FormData();
  for (const [k, v] of Object.entries(fields)) fd.append(k, v);
  return fd;
}
const signIn = (id: string, email: string, twoFactorEnabled = false) => {
  state.session = { user: { id, email, name: "", twoFactorEnabled }, session: { createdAt: new Date() } };
};
const asOwner = () => signIn(ownerId, "owner@example.com", true);
const asMember = () => signIn(userId, "rafi@example.com");
const person = async () => (await db.select().from(people).where(eq(people.id, personId)))[0];
const sent = (template: string) => state.emails.filter((e) => e.template === template);

const PROFILE = {
  name: "Rafi Hasan",
  handle: "rafi",
  role: "Developer",
  location: "Dhaka",
  bio: "Builds dashboards.",
  focus: "Dashboards",
  visibility: "public",
  photo: "keep",
  skills: "Accessibility\nPerformance",
  technologies: JSON.stringify(["nextdotjs", "postgresql"]),
  experience: JSON.stringify([{ role: "Developer", org: "Acme", start: "2021-06", end: "", summary: "Internal tools." }]),
  projects: JSON.stringify([{ kind: "free", title: "Habit app", url: "https://example.com/habits", year: "2023", summary: "A small habit tracker." }]),
};

beforeAll(async () => {
  const pg = createPgliteDb();
  await migratePglite(pg.client);
  db = pg.db;
  setDb(db);
  auth = createAuth({ db, secret: "t".repeat(40), baseURL: "http://localhost:3000", adminEmails: ADMINS, sendEmail: async () => undefined, production: false });
  const [owner] = await db.insert(users).values({ name: "Shakil Ahmed", email: "owner@example.com", twoFactorEnabled: true }).returning();
  ownerId = owner.id;
  await db.insert(roles).values({ userId: ownerId, role: "admin" });
  const invite = await inviteTeamMember(db, { email: "rafi@example.com", name: "Rafi Hasan", role: "Developer", invitedBy: ownerId, adminEmails: ADMINS });
  personId = invite.personId;
  userId = (await acceptInvite({ auth, db, token: invite.token, name: "Rafi Hasan", password: "a-long-team-password" })).userId;
});

beforeEach(() => {
  state.session = null;
  state.emails.length = 0;
});

describe("team profile extras, approval and emails", () => {
  it("a sent profile keeps the extras as a draft and emails the member and every admin", async () => {
    asMember();
    expect(await saveMyProfile(IDLE, form({ intent: "submit", ...PROFILE }))).toMatchObject({ status: "ok" });
    const p = await person();
    expect(p.pendingProfile).toMatchObject({
      skills: ["Accessibility", "Performance"],
      technologies: ["nextdotjs", "postgresql"],
      experience: [{ role: "Developer", org: "Acme", start: "2021-06" }],
      projects: [{ kind: "free", title: "Habit app" }],
    });
    // Nothing public until approved.
    expect(p.skills).toEqual([]);

    expect(sent("profile-submitted")).toHaveLength(1);
    expect(sent("profile-submitted")[0]).toMatchObject({ to: "rafi@example.com", subject: "We have your profile | shakilxvs", props: { what: "profile" } });
    const alert = sent("profile-review-alert");
    expect(alert.map((e) => e.to)).toEqual(["owner@example.com"]);
    expect(alert[0]).toMatchObject({ subject: "Rafi Hasan sent profile for approval", props: { url: expect.stringContaining(`/admin/people/${personId}`) } });
    expect(alert[0].props.changed).toContain("Skills");
    expect(alert[0].html).toContain("Skills");
  });

  it("a draft that isn't sent emails no one", async () => {
    asMember();
    expect(await saveMyProfile(IDLE, form({ intent: "draft", ...PROFILE, skills: "Accessibility" }))).toMatchObject({ status: "ok" });
    expect(state.emails).toHaveLength(0);
    // Send it again for the approval below.
    await saveMyProfile(IDLE, form({ intent: "submit", ...PROFILE }));
  });

  it("the owner edits the approval email's text in the email center", async () => {
    asOwner();
    // Only the subject changes; the other fields stay the built-in text.
    const ok = await saveEmailText(IDLE, form({ template: "profile-approved", intent: "save", "copy.subject": "You're live, {first}" }));
    expect(ok.status).toBe("ok");
    expect(await db.select().from(emailCopy)).toEqual([expect.objectContaining({ template: "profile-approved", copy: { subject: "You're live, {first}" } })]);
    // The composer's emails have no fixed text.
    expect(await saveEmailText(IDLE, form({ template: "compose", intent: "save", "copy.subject": "x" }))).toMatchObject({ status: "error" });
    // A member can't edit email text.
    asMember();
    await expect(saveEmailText(IDLE, form({ template: "profile-approved", intent: "save", "copy.subject": "x" }))).rejects.toThrow();
  });

  it("approval copies the extras to the live profile and sends the owner's text", async () => {
    asOwner();
    const p = await person();
    await expect(approveProfile(IDLE, form({ id: personId, pendingAt: p.pendingAt!.toISOString() }))).rejects.toBeInstanceOf(RedirectError);
    const live = await person();
    expect(live).toMatchObject({
      status: "active",
      skills: ["Accessibility", "Performance"],
      technologies: ["nextdotjs", "postgresql"],
      experience: [{ role: "Developer", org: "Acme", start: "2021-06", end: "", summary: "Internal tools." }],
      projects: [{ kind: "free", title: "Habit app", url: "https://example.com/habits", year: "2023", summary: "A small habit tracker." }],
    });
    const mine = sent("profile-approved");
    expect(mine).toHaveLength(1);
    expect(mine[0]).toMatchObject({ to: "rafi@example.com", subject: "You're live, Rafi", props: { url: expect.stringContaining("/team/rafi") } });
    // The fields the owner left alone kept the built-in text.
    expect(mine[0].html).toContain("It&#x27;s live at");
    const record = sent("profile-approved-alert");
    expect(record.map((e) => e.to)).toEqual(["owner@example.com"]);
    expect(record[0].html).toContain("Shakil Ahmed approved Rafi Hasan&#x27;s profile");
  });

  it("later changes are 'profile changes', and resetting the text brings back the built-in subject", async () => {
    asMember();
    await saveMyProfile(IDLE, form({ intent: "submit", ...PROFILE, skills: "Accessibility\nPerformance\nTesting" }));
    expect(sent("profile-submitted")[0]).toMatchObject({ subject: "We have your profile changes | shakilxvs", props: { what: "profile changes" } });

    asOwner();
    expect(await saveEmailText(IDLE, form({ template: "profile-approved", intent: "reset" }))).toMatchObject({ status: "ok" });
    expect(await db.select().from(emailCopy)).toHaveLength(0);
    const p = await person();
    await expect(approveProfile(IDLE, form({ id: personId, pendingAt: p.pendingAt!.toISOString() }))).rejects.toBeInstanceOf(RedirectError);
    expect(sent("profile-approved")[0].subject).toBe("Approved: your profile changes | shakilxvs");
    expect((await person()).skills).toEqual(["Accessibility", "Performance", "Testing"]);
  });

  it("an old draft without extras keeps the live ones on approval", async () => {
    // As saved before the extras existed: no skills, technologies, experience or projects keys.
    const pending = { name: "Rafi Hasan", handle: "rafi", role: "Developer", location: "Dhaka", bio: "Bio.", focus: [], socials: [], photo: null, visibility: "public" as const };
    await db.update(people).set({ pendingProfile: pending, pendingAt: new Date() }).where(eq(people.id, personId));
    const before = await person();
    asOwner();
    await expect(approveProfile(IDLE, form({ id: personId, pendingAt: before.pendingAt!.toISOString() }))).rejects.toBeInstanceOf(RedirectError);
    expect((await person()).skills).toEqual(["Accessibility", "Performance", "Testing"]);
  });
});

describe("portfolio profile block", () => {
  // The block only reads slug, title and summary.
  const work = [{ slug: "acme-site", title: "Acme site", summary: "A site.", image: null as unknown as FeaturedProject["image"] }];
  it("resolves case studies, keeps free entries and drops unknown slugs", () => {
    const p = portfolioProfile(
      {
        skills: ["Accessibility"],
        technologies: [],
        experience: [],
        projects: [
          { kind: "work", slug: "acme-site" },
          { kind: "work", slug: "gone" },
          { kind: "free", title: "Habit app", url: "", year: "2023", summary: "" },
        ],
      },
      work,
    );
    expect(p?.projects).toEqual([
      { key: "w:acme-site", title: "Acme site", note: "A site.", year: "", workSlug: "acme-site", url: null },
      { key: "f:2", title: "Habit app", note: "", year: "2023", workSlug: null, url: null },
    ]);
  });
  it("is null when the profile has nothing to show", () => {
    expect(portfolioProfile({ skills: [], technologies: [], experience: [], projects: [{ kind: "work", slug: "gone" }] }, work)).toBeNull();
  });
});

describe("0033_team_profiles migration (home team section)", () => {
  const SQL = readFileSync(path.join(process.cwd(), "drizzle/0033_team_profiles.sql"), "utf8").split("--> statement-breakpoint");
  const DATA = SQL.filter((s) => s.includes("home.team"));
  const SEO = { title: "", description: "", image: null, noindex: false };
  let mdb: Db;
  let client: PGlite;
  const run = async () => {
    for (const stmt of DATA) await client.exec(stmt);
  };

  beforeEach(async () => {
    const pg = createPgliteDb();
    await migratePglite(pg.client);
    mdb = pg.db;
    client = pg.client;
  });

  it("adds the team section after the founder note, in the draft and the live page, once", async () => {
    const sections = [
      { id: "h-0", type: "home.hero", props: {}, visible: true },
      { id: "h-1", type: "home.founder", props: {}, visible: true },
      { id: "h-2", type: "home.log", props: {}, visible: true },
    ];
    const [home] = await mdb
      .insert(pages)
      .values({ slug: "home", kind: "system", title: "home", status: "published", published: { title: "home", seo: SEO, sections } })
      .returning({ id: pages.id });
    await mdb.insert(pageSections).values([
      { pageId: home.id, sortOrder: 0, type: "home.hero", props: {} },
      { pageId: home.id, sortOrder: 1, type: "home.founder", props: {} },
      { pageId: home.id, sortOrder: 2, type: "home.log", props: {} },
    ]);
    await run();
    await run();

    const drafts = await mdb.select().from(pageSections).where(eq(pageSections.pageId, home.id)).orderBy(pageSections.sortOrder);
    expect(drafts.map((d) => d.type)).toEqual(["home.hero", "home.founder", "home.team", "home.log"]);
    const team = drafts[2];
    expect(team.props).toMatchObject({ title: "The team", members: [], showFounder: true });
    const [page] = await mdb.select().from(pages).where(eq(pages.id, home.id));
    expect(page.published!.sections.map((s) => s.type)).toEqual(["home.hero", "home.founder", "home.team", "home.log"]);
    // Same id in both, so the page doesn't show as changed.
    expect(page.published!.sections[2].id).toBe(team.id);
  });

  it("leaves a home page that already has one, and a database with no pages, alone", async () => {
    await run();
    expect(await mdb.select().from(pageSections)).toHaveLength(0);
    const [home] = await mdb
      .insert(pages)
      .values({ slug: "home", kind: "system", title: "home", status: "published", published: { title: "home", seo: SEO, sections: [] } })
      .returning({ id: pages.id });
    await mdb.insert(pageSections).values({ pageId: home.id, sortOrder: 4, type: "home.team", props: { title: "Mine" }, visible: false });
    await run();
    const rows = await mdb.select().from(pageSections);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ props: { title: "Mine" }, visible: false });
  });
});

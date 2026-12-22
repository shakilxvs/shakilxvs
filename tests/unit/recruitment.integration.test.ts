import { and, eq } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createAuth, type Auth } from "@/lib/auth/config";
import { createPgliteDb, type Db } from "@/lib/db/client";
import { migratePglite } from "@/lib/db/migrate";
import { resetEnvCache } from "@/env";
import { applicationEvents, applicationFiles, applications, auditLog, invites, jobs, people, roles, sessions, users } from "@/lib/db/schema";

// Recruitment and onboarding end to end on in-memory Postgres (PGlite), with the real
// requireRole. Only the session lookup and Next's request/cache APIs are stubbed.
const state = vi.hoisted(() => {
  process.env.ADMIN_EMAILS = "owner@example.com";
  return {
    session: null as null | { user: { id: string; email: string; name: string; twoFactorEnabled: boolean }; session: { createdAt: Date } },
    /** Every email asked for, passed on to the real sender (which skips it: Resend is off here). */
    emails: [] as { template: string; to: string; props: Record<string, unknown> }[],
  };
});

class RedirectError extends Error {
  constructor(public url: string) {
    super(`REDIRECT ${url}`);
  }
}
class NotFoundError extends Error {}

vi.mock("next/headers", () => ({ headers: async () => new Headers({ "user-agent": "vitest" }) }));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new RedirectError(url);
  },
  notFound: () => {
    throw new NotFoundError("NOT_FOUND");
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
    sendEmail: (input: Parameters<typeof real.sendEmail>[0]) => {
      state.emails.push(input as never);
      return real.sendEmail(input);
    },
  };
});

const { setDb } = await import("@/lib/db");
const { moveApplication, addApplicationNote, rateApplication } = await import("@/modules/recruitment/applications-actions");
const { storeApplication } = await import("@/modules/recruitment/applications");
const { sendTeamInvite, cancelTeamInvite, approveProfile, resendMemberInvite } = await import("@/modules/people/team-actions");
const { adminPersonHire } = await import("@/modules/people/admin");
const { saveMyProfile } = await import("@/modules/people/hub-actions");
const { savePerson } = await import("@/modules/people/admin-actions");
const { acceptInvite, claimInvite, createInvite, InviteError } = await import("@/modules/people/invites");
const { dbListPeople } = await import("@/modules/people/repo");
const { GET: openFile } = await import("@/app/api/admin/applications/files/[id]/route");

let db: Db;
let auth: Auth;
let ownerId: string;
let clientId: string;
let appId: string;
let jobId: string;
const IDLE = { status: "idle" } as const;
const PASSWORD = "a-long-team-password";

function form(fields: Record<string, string | string[]>) {
  const fd = new FormData();
  for (const [k, v] of Object.entries(fields)) for (const x of Array.isArray(v) ? v : [v]) fd.append(k, x);
  return fd;
}
const signIn = (id: string, email: string, name = "", twoFactorEnabled = true) => {
  state.session = { user: { id, email, name, twoFactorEnabled }, session: { createdAt: new Date() } };
};
const asOwner = () => signIn(ownerId, "owner@example.com", "Owner");
const tokenFrom = (message: string) => /\/join\?token=([A-Za-z0-9_-]{43})/.exec(message)?.[1] ?? "";

beforeAll(async () => {
  const pg = createPgliteDb();
  await migratePglite(pg.client);
  db = pg.db;
  setDb(db);
  auth = createAuth({ db, secret: "t".repeat(40), baseURL: "http://localhost:3000", adminEmails: ["owner@example.com"], sendEmail: async () => undefined, production: false });
  const [owner] = await db.insert(users).values({ name: "Owner", email: "owner@example.com", twoFactorEnabled: true }).returning();
  const [client] = await db.insert(users).values({ name: "Client", email: "client@example.com" }).returning();
  ownerId = owner.id;
  clientId = client.id;
  await db.insert(roles).values([
    { userId: ownerId, role: "admin" },
    { userId: clientId, role: "client" },
  ]);
  const [job] = await db
    .insert(jobs)
    .values({ slug: "test-engineer", title: "Test Engineer", department: "engineering", status: "published", summary: "Tests.", location: "Remote" })
    .returning();
  jobId = job.id;
  ({ id: appId } = await storeApplication(db, {
    jobId,
    jobTitle: job.title,
    formId: null,
    name: "Rafi Karim",
    email: "Rafi@Example.com",
    answers: [{ key: "note", label: "Note", type: "textarea", value: "Hello" }],
    files: [],
  }));
});

beforeEach(() => {
  state.session = null;
});

describe("authorization", () => {
  it("sends signed-out visitors to sign-in and blocks non-admins with a 404", async () => {
    await expect(moveApplication(IDLE, form({ id: appId, to: "screening" }))).rejects.toBeInstanceOf(RedirectError);
    signIn(clientId, "client@example.com");
    await expect(moveApplication(IDLE, form({ id: appId, to: "screening" }))).rejects.toBeInstanceOf(NotFoundError);
    await expect(sendTeamInvite(IDLE, form({ id: appId }))).rejects.toBeInstanceOf(NotFoundError);
    await expect(approveProfile(IDLE, form({ id: crypto.randomUUID() }))).rejects.toBeInstanceOf(NotFoundError);
    await expect(saveMyProfile(IDLE, form({ name: "x", handle: "x", visibility: "public" }))).rejects.toBeInstanceOf(NotFoundError);
    const [app] = await db.select().from(applications).where(eq(applications.id, appId));
    expect(app.stage).toBe("applied");
  });
});

describe("pipeline", () => {
  it("stores the application with a lowercased email and an 'applied' event", async () => {
    const [app] = await db.select().from(applications).where(eq(applications.id, appId));
    expect(app).toMatchObject({ email: "rafi@example.com", stage: "applied", jobTitle: "Test Engineer" });
    expect(app.ref).toMatch(/^AP-[0-9A-F]{8}$/);
    const events = await db.select().from(applicationEvents).where(eq(applicationEvents.applicationId, appId));
    expect(events.map((e) => e.type)).toEqual(["applied"]);
  });

  it("moves through stages with a timeline event and an audit entry each time", async () => {
    asOwner();
    for (const to of ["screening", "shortlisted", "interview", "offer"]) {
      expect(await moveApplication(IDLE, form({ id: appId, to }))).toMatchObject({ status: "ok" });
    }
    const audits = await db.select().from(auditLog).where(and(eq(auditLog.entityId, appId), eq(auditLog.action, "application.stage")));
    expect(audits).toHaveLength(4);
    const stages = await db.select().from(applicationEvents).where(and(eq(applicationEvents.applicationId, appId), eq(applicationEvents.type, "stage")));
    expect(stages.at(-1)).toMatchObject({ fromStage: "interview", toStage: "offer", actorId: ownerId });
  });

  it("refuses moves the rules don't allow", async () => {
    asOwner();
    await moveApplication(IDLE, form({ id: appId, to: "interview" }));
    expect(await moveApplication(IDLE, form({ id: appId, to: "hired" }))).toMatchObject({ status: "error" });
    await moveApplication(IDLE, form({ id: appId, to: "offer" }));
  });

  it("keeps notes private and ratings within 1 to 5", async () => {
    asOwner();
    expect(await addApplicationNote(IDLE, form({ id: appId, body: "Strong portfolio." }))).toMatchObject({ status: "ok" });
    expect(await rateApplication(IDLE, form({ id: appId, rating: "4" }))).toMatchObject({ status: "ok" });
    expect(await rateApplication(IDLE, form({ id: appId, rating: "9" }))).toMatchObject({ status: "error" });
    const [app] = await db.select().from(applications).where(eq(applications.id, appId));
    expect(app.rating).toBe(4);
  });
});

describe("hire → invite → profile → approval", () => {
  let token = "";
  let memberId = "";

  it("only invites a hired applicant", async () => {
    asOwner();
    expect(await sendTeamInvite(IDLE, form({ id: appId }))).toMatchObject({ status: "error" });
    expect(await moveApplication(IDLE, form({ id: appId, to: "hired" }))).toMatchObject({ status: "ok" });
    const res = await sendTeamInvite(IDLE, form({ id: appId, role: "QA engineer" }));
    expect(res.status).toBe("ok");
    token = tokenFrom(res.status === "ok" ? res.message : "");
    expect(token).toHaveLength(43);
    const [row] = await db.select().from(invites).where(eq(invites.applicationId, appId));
    expect(row.tokenHash).not.toBe(token);
    expect(row.expiresAt.getTime() - row.createdAt.getTime()).toBeGreaterThanOrEqual(72 * 3600_000 - 5000);
  });

  it("a new invite revokes the older one, and a revoked link doesn't work", async () => {
    asOwner();
    const res = await sendTeamInvite(IDLE, form({ id: appId, role: "QA engineer" }));
    const fresh = tokenFrom(res.status === "ok" ? res.message : "");
    await expect(acceptInvite({ auth, db, token, name: "Rafi", password: PASSWORD })).rejects.toMatchObject({ code: "invalid" });
    token = fresh;
  });

  it("a hire invite congratulates them, keeps one person, and links application and member", async () => {
    const [app] = await db.select().from(applications).where(eq(applications.id, appId));
    const invitesSent = state.emails.filter((e) => e.template === "team-invite");
    expect(invitesSent.length).toBeGreaterThanOrEqual(2);
    for (const e of invitesSent) expect(e.props).toMatchObject({ role: "QA engineer", hired: { ref: app.ref } });
    // Two invites for the same hire, one person.
    const rows = await db.select().from(invites).where(eq(invites.applicationId, appId));
    expect(rows.length).toBeGreaterThanOrEqual(2);
    expect(new Set(rows.map((r) => r.personId)).size).toBe(1);
    // Member → application.
    expect(await adminPersonHire(db, rows[0].personId!)).toMatchObject({ id: appId, ref: app.ref, jobTitle: "Test Engineer" });
    // A resend from the Team page still reads as a hire.
    asOwner();
    state.emails.length = 0;
    const again = await resendMemberInvite(IDLE, form({ id: rows[0].personId! }));
    expect(again.status).toBe("ok");
    expect(state.emails.find((e) => e.template === "team-invite")?.props).toMatchObject({ hired: { ref: app.ref } });
    token = tokenFrom(again.status === "ok" ? again.message : "");
  });

  it("refuses an expired invite", async () => {
    const { token: old } = await createInvite(db, { email: "late@example.com", name: "", role: "", applicationId: null, invitedBy: ownerId }, new Date(Date.now() - 73 * 3600_000));
    await expect(acceptInvite({ auth, db, token: old, name: "Late", password: PASSWORD })).rejects.toBeInstanceOf(InviteError);
  });

  it("a failed step undoes the half-made account and leaves the invite usable", async () => {
    const { token: t2 } = await createInvite(db, { email: "half@example.com", name: "", role: "", applicationId: null, invitedBy: ownerId });
    // The profile insert fails (e.g. a database error) after the account was created.
    const broken = new Proxy(db, {
      get(target, prop, recv) {
        if (prop === "insert") return (table: unknown) => (table === people ? { values: () => { throw new Error("boom"); } } : target.insert(table as never));
        const v = Reflect.get(target, prop, recv);
        return typeof v === "function" ? v.bind(target) : v;
      },
    });
    await expect(acceptInvite({ auth, db: broken as Db, token: t2, name: "Half", password: PASSWORD })).rejects.toThrow("boom");
    expect(await db.select().from(users).where(eq(users.email, "half@example.com"))).toHaveLength(0);
    // The same link still works once the problem is gone.
    const ok = await acceptInvite({ auth, db, token: t2, name: "Half", password: PASSWORD });
    expect(ok.email).toBe("half@example.com");
    expect((await db.select().from(roles).where(eq(roles.userId, ok.userId))).map((r) => r.role)).toEqual(["team"]);
  });

  it("accepting creates the account, the team role and a hidden pending profile", async () => {
    const res = await acceptInvite({ auth, db, token, name: "Rafi Karim", password: PASSWORD });
    memberId = res.userId;
    expect(res.email).toBe("rafi@example.com");
    expect((await db.select().from(roles).where(eq(roles.userId, memberId))).map((r) => r.role)).toEqual(["team"]);
    const [p] = await db.select().from(people).where(eq(people.userId, memberId));
    expect(p).toMatchObject({ status: "pending", visibility: "hidden", handle: "rafi-karim", role: "QA engineer" });
    expect((await dbListPeople(db)).some((x) => x.handle === "rafi-karim")).toBe(false);
  });

  it("is single-use, even when claimed twice", async () => {
    await expect(acceptInvite({ auth, db, token, name: "Again", password: PASSWORD })).rejects.toMatchObject({ code: "invalid" });
    expect(await claimInvite(db, token)).toBeNull();
    const ctx = await auth.$context;
    const found = await ctx.internalAdapter.findUserByEmail("rafi@example.com", { includeAccounts: true });
    expect(found?.accounts.some((a) => a.providerId === "credential")).toBe(true);
  });

  it("the member's edits wait for approval and nothing is public yet", async () => {
    signIn(memberId, "rafi@example.com", "Rafi Karim", false);
    const res = await saveMyProfile(
      IDLE,
      form({
        intent: "submit",
        name: "Rafi Karim",
        handle: "rafi",
        location: "Dhaka, Bangladesh",
        bio: "I break things on purpose so customers never do. Test automation and release checks.",
        focus: "Playwright\nVitest",
        linkLabel: ["GitHub"],
        linkHref: ["https://github.com/example"],
        visibility: "public",
        photo: "keep",
      }),
    );
    expect(res).toMatchObject({ status: "ok" });
    const [p] = await db.select().from(people).where(eq(people.userId, memberId));
    expect(p.pendingAt).not.toBeNull();
    expect(p.pendingProfile).toMatchObject({ handle: "rafi", visibility: "public", focus: ["Playwright", "Vitest"] });
    expect(p.handle).toBe("rafi-karim");
    expect((await dbListPeople(db)).some((x) => x.handle === "rafi")).toBe(false);
  });

  it("a member can't take someone else's handle or link to non-https sites", async () => {
    signIn(memberId, "rafi@example.com", "Rafi Karim", false);
    await db.insert(people).values({ handle: "taken", name: "Someone", status: "active" });
    const base = { intent: "submit", name: "Rafi", visibility: "public", photo: "keep" };
    expect(await saveMyProfile(IDLE, form({ ...base, handle: "taken" }))).toMatchObject({ status: "error", fieldErrors: { handle: expect.any(String) } });
    expect(await saveMyProfile(IDLE, form({ ...base, handle: "rafi", linkLabel: ["x"], linkHref: ["javascript:alert(1)"] }))).toMatchObject({
      status: "error",
      fieldErrors: { links: expect.any(String) },
    });
  });

  it("approval refuses a profile changed after the review opened, and an unsent draft", async () => {
    signIn(memberId, "rafi@example.com", "Rafi Karim", false);
    await saveMyProfile(IDLE, form({ intent: "submit", name: "Rafi Karim", handle: "rafi", visibility: "public", photo: "keep", bio: "Bio.", focus: "QA" }));
    const [seen] = await db.select().from(people).where(eq(people.userId, memberId));
    const reviewed = seen.pendingAt!.toISOString();
    // The member saves something else (and sends it again) while the owner is reading.
    await new Promise((r) => setTimeout(r, 5));
    await saveMyProfile(IDLE, form({ intent: "submit", name: "Rafi Karim", handle: "rafi", visibility: "public", photo: "keep", bio: "Unseen bio.", focus: "QA" }));
    asOwner();
    expect(await approveProfile(IDLE, form({ id: seen.id, pendingAt: reviewed }))).toMatchObject({ status: "error", message: expect.stringContaining("changed their profile") });
    expect(await approveProfile(IDLE, form({ id: seen.id }))).toMatchObject({ status: "error" });
    // A draft that was saved but never sent can't be approved at all.
    signIn(memberId, "rafi@example.com", "Rafi Karim", false);
    await saveMyProfile(IDLE, form({ intent: "draft", name: "Rafi Karim", handle: "rafi", visibility: "public", photo: "keep", bio: "Draft.", focus: "QA" }));
    asOwner();
    expect(await approveProfile(IDLE, form({ id: seen.id, pendingAt: reviewed }))).toMatchObject({ status: "error", message: expect.stringContaining("no changes waiting") });
    const [still] = await db.select().from(people).where(eq(people.id, seen.id));
    expect(still.approvedAt).toBeNull();
  });

  it("approval puts the profile live", async () => {
    signIn(memberId, "rafi@example.com", "Rafi Karim", false);
    await saveMyProfile(IDLE, form({ intent: "submit", name: "Rafi Karim", handle: "rafi", visibility: "public", photo: "keep", bio: "Bio.", focus: "QA" }));
    const [p] = await db.select().from(people).where(eq(people.userId, memberId));
    asOwner();
    await expect(approveProfile(IDLE, form({ id: p.id, pendingAt: p.pendingAt!.toISOString() }))).rejects.toMatchObject({ url: `/admin/people/${p.id}?approved=1` });
    const [after] = await db.select().from(people).where(eq(people.id, p.id));
    expect(after).toMatchObject({ status: "active", visibility: "public", handle: "rafi", pendingProfile: null, pendingAt: null });
    expect(after.approvedAt).not.toBeNull();
    expect((await dbListPeople(db)).find((x) => x.handle === "rafi")).toMatchObject({ listed: true });
  });

  it("making a member former removes the role, ends their sessions and keeps the record", async () => {
    const [p] = await db.select().from(people).where(eq(people.userId, memberId));
    await db.insert(sessions).values({ token: "s-1", userId: memberId, expiresAt: new Date(Date.now() + 3600_000) });
    asOwner();
    const res = await savePerson(
      IDLE,
      form({ id: p.id, name: p.name, handle: p.handle, role: p.role, discipline: "engineering", location: p.location, bio: p.bio, visibility: "public", status: "former", alumni: "on" }),
    );
    expect(res, JSON.stringify(res)).toMatchObject({ status: "ok" });
    expect(await db.select().from(roles).where(eq(roles.userId, memberId))).toHaveLength(0);
    expect(await db.select().from(sessions).where(eq(sessions.userId, memberId))).toHaveLength(0);
    const listed = (await dbListPeople(db)).find((x) => x.handle === "rafi");
    expect(listed).toMatchObject({ alumni: true, listed: false });
    expect(await db.select().from(auditLog).where(eq(auditLog.action, "person.offboard"))).toHaveLength(1);
  });

  it("an admin can revoke an open invite", async () => {
    asOwner();
    const { invite } = await createInvite(db, { email: "x@example.com", name: "", role: "", applicationId: null, invitedBy: ownerId });
    expect(await cancelTeamInvite(IDLE, form({ inviteId: invite.id }))).toMatchObject({ status: "ok" });
    expect(await cancelTeamInvite(IDLE, form({ inviteId: invite.id }))).toMatchObject({ status: "error" });
  });
});

describe("private applicant files", () => {
  const call = (id: string) => openFile(new Request(`http://localhost/api/admin/applications/files/${id}`), { params: Promise.resolve({ id }) });

  it("opens only for admins, is logged, and redirects to a 5-minute signed link", async () => {
    const [file] = await db
      .insert(applicationFiles)
      .values({ applicationId: appId, fieldKey: "cv", publicId: "site/applications/cv-1", resourceType: "raw", format: "pdf", bytes: 2048, originalName: "cv.pdf" })
      .returning();
    await expect(call(file.id)).rejects.toBeInstanceOf(RedirectError);
    signIn(clientId, "client@example.com");
    await expect(call(file.id)).rejects.toBeInstanceOf(NotFoundError);

    asOwner();
    expect((await call(file.id)).status).toBe(503); // no Cloudinary keys: nothing to sign with

    process.env.CLOUDINARY_API_KEY = "k";
    process.env.CLOUDINARY_API_SECRET = "s".repeat(20);
    resetEnvCache();
    try {
      const res = await call(file.id);
      expect(res.status).toBe(303);
      expect(res.headers.get("cache-control")).toBe("no-store");
      const url = new URL(res.headers.get("location")!);
      expect(url.hostname).toBe("api.cloudinary.com");
      expect(url.searchParams.get("type")).toBe("authenticated");
      expect(url.searchParams.get("public_id")).toBe("site/applications/cv-1");
      expect(Number(url.searchParams.get("expires_at")) - Number(url.searchParams.get("timestamp"))).toBe(300);
      expect(await db.select().from(auditLog).where(eq(auditLog.action, "application.file_view"))).toHaveLength(1);
      expect((await call(crypto.randomUUID())).status).toBe(404);
    } finally {
      delete process.env.CLOUDINARY_API_KEY;
      delete process.env.CLOUDINARY_API_SECRET;
      resetEnvCache();
    }
  });
});

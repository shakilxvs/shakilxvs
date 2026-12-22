import { and, eq } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createAuth, type Auth } from "@/lib/auth/config";
import { createPgliteDb, type Db } from "@/lib/db/client";
import { migratePglite } from "@/lib/db/migrate";
import { auditLog, invites, people, roles, sessions, users } from "@/lib/db/schema";

// Team lifecycle (directive 9.2) on in-memory Postgres (PGlite), with the real requireRole and
// the real Better Auth sign-in: invite → join → pending → approve → suspend → reactivate →
// archive / revoke. Only the session lookup and Next's request/cache APIs are stubbed.
const state = vi.hoisted(() => {
  process.env.ADMIN_EMAILS = "owner@example.com";
  return {
    session: null as null | { user: { id: string; email: string; name: string; twoFactorEnabled: boolean }; session: { createdAt: Date } },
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
vi.mock("@/modules/email", () => ({
  sendEmail: async (input: { template: string; to: string; props: Record<string, unknown> }) => {
    state.emails.push(input);
    return { status: "sent" };
  },
}));

const { setDb } = await import("@/lib/db");
const { inviteMember, memberLifecycle, resendMemberInvite, approveProfile } = await import("@/modules/people/team-actions");
const { saveMyProfile } = await import("@/modules/people/hub-actions");
const { savePerson } = await import("@/modules/people/admin-actions");
const { acceptInvite } = await import("@/modules/people/invites");
const { allowedActions, applyLifecycle, inviteTeamMember, LifecycleError, TeamInviteError } = await import("@/modules/people/lifecycle");
const { dbListPeople } = await import("@/modules/people/repo");
const { requireRole } = await import("@/lib/auth/guard");

let db: Db;
let auth: Auth;
let ownerId: string;
const IDLE = { status: "idle" } as const;
const PASSWORD = "a-long-team-password";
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
const tokenFrom = (message: string) => /\/join\?token=([A-Za-z0-9_-]{43})/.exec(message)?.[1] ?? "";
const person = async (id: string) => (await db.select().from(people).where(eq(people.id, id)))[0];
const rolesOf = async (userId: string) => (await db.select().from(roles).where(eq(roles.userId, userId))).map((r) => r.role);
const sessionsOf = async (userId: string) => (await db.select().from(sessions).where(eq(sessions.userId, userId))).length;
const passwordSignIn = (email: string) => auth.api.signInEmail({ body: { email, password: PASSWORD } });

/** Invite → join → send the profile → approve: an active member with one live session. */
async function activeMember(email: string, name: string) {
  const { token, personId } = await inviteTeamMember(db, { email, name, role: "Designer", invitedBy: ownerId, adminEmails: ADMINS });
  const { userId } = await acceptInvite({ auth, db, token, name, password: PASSWORD });
  await db.update(people).set({ status: "active", visibility: "public", approvedAt: new Date() }).where(eq(people.id, personId));
  await passwordSignIn(email);
  return { personId, userId };
}

beforeAll(async () => {
  const pg = createPgliteDb();
  await migratePglite(pg.client);
  db = pg.db;
  setDb(db);
  auth = createAuth({ db, secret: "t".repeat(40), baseURL: "http://localhost:3000", adminEmails: ADMINS, sendEmail: async () => undefined, production: false });
  const [owner] = await db.insert(users).values({ name: "Owner", email: "owner@example.com", twoFactorEnabled: true }).returning();
  ownerId = owner.id;
  await db.insert(roles).values({ userId: ownerId, role: "admin" });
});

beforeEach(() => {
  state.session = null;
  state.emails.length = 0;
});

describe("allowedActions", () => {
  const a = (status: Parameters<typeof allowedActions>[0]["status"], suspended = false, isFounder = false) => allowedActions({ status, suspended, isFounder });
  it("offers each owner action only where it makes sense", () => {
    expect(a("invited")).toEqual(["revoke", "archive"]);
    expect(a("pending")).toEqual(["reject", "suspend", "archive"]);
    expect(a("active")).toEqual(["suspend", "revoke", "archive"]);
    expect(a("on_leave")).toEqual(["suspend", "revoke", "archive"]);
    expect(a("former")).toEqual(["reactivate", "archive"]);
    expect(a("archived")).toEqual(["reactivate"]);
    expect(a("active", true)).toEqual(["reactivate", "archive", "revoke"]);
  });
  it("never offers anything for the founder", () => {
    expect(a("active", false, true)).toEqual([]);
  });
});

describe("direct invite from Admin → Team", () => {
  it("is admin only", async () => {
    await expect(inviteMember(IDLE, form({ name: "X", email: "x@example.com" }))).rejects.toBeInstanceOf(RedirectError);
    const [u] = await db.insert(users).values({ name: "Member", email: "plain@example.com" }).returning();
    await db.insert(roles).values({ userId: u.id, role: "team" });
    signIn(u.id, "plain@example.com");
    await expect(inviteMember(IDLE, form({ name: "X", email: "x@example.com" }))).rejects.toBeInstanceOf(NotFoundError);
    await expect(memberLifecycle(IDLE, form({ id: crypto.randomUUID(), intent: "suspend" }))).rejects.toBeInstanceOf(NotFoundError);
  });

  it("validates the form", async () => {
    asOwner();
    const res = await inviteMember(IDLE, form({ name: "", email: "not-an-email" }));
    expect(res).toMatchObject({ status: "error" });
  });

  it("creates an Invited profile, emails a single-use link and needs no application", async () => {
    asOwner();
    const res = await inviteMember(IDLE, form({ name: "Nadia Rahman", email: "Nadia@Example.com", role: "Brand designer" }));
    expect(res.status).toBe("ok");
    const token = tokenFrom(res.status === "ok" ? res.message : "");
    expect(token).toHaveLength(43);

    const [inv] = await db.select().from(invites).where(eq(invites.email, "nadia@example.com"));
    expect(inv).toMatchObject({ applicationId: null, role: "Brand designer", invitedBy: ownerId });
    const p = await person(inv.personId!);
    expect(p).toMatchObject({ status: "invited", visibility: "hidden", userId: null, name: "Nadia Rahman", role: "Brand designer" });
    expect(state.emails).toHaveLength(1);
    expect(state.emails[0]).toMatchObject({ template: "team-invite", to: "nadia@example.com" });
    expect(String(state.emails[0].props.url)).toContain(`/join?token=${token}`);
    expect(await db.select().from(auditLog).where(and(eq(auditLog.action, "invite.create"), eq(auditLog.entityId, inv.id)))).toHaveLength(1);
    // Not on the public site.
    expect((await dbListPeople(db)).some((x) => x.name === "Nadia Rahman")).toBe(false);
  });

  it("re-inviting the same address reuses the profile and kills the old link", async () => {
    asOwner();
    const first = await inviteMember(IDLE, form({ name: "Imran", email: "imran@example.com", role: "Dev" }));
    const again = await inviteMember(IDLE, form({ name: "Imran Hossain", email: "imran@example.com", role: "Engineer" }));
    const [t1, t2] = [first, again].map((r) => tokenFrom(r.status === "ok" ? r.message : ""));
    expect(t1).not.toBe(t2);
    const rows = await db.select().from(invites).where(eq(invites.email, "imran@example.com"));
    expect(rows).toHaveLength(2);
    expect(new Set(rows.map((r) => r.personId)).size).toBe(1);
    expect(rows.filter((r) => r.revokedAt === null)).toHaveLength(1);
    await expect(acceptInvite({ auth, db, token: t1, name: "Imran", password: PASSWORD })).rejects.toMatchObject({ code: "invalid" });
    expect(await person(rows[0].personId!)).toMatchObject({ status: "invited", name: "Imran Hossain", role: "Engineer" });
  });

  it("refuses owner addresses and existing accounts", async () => {
    await expect(inviteTeamMember(db, { email: "Owner@example.com", name: "O", role: "", invitedBy: ownerId, adminEmails: ADMINS })).rejects.toMatchObject({ code: "admin-email" });
    await expect(inviteTeamMember(db, { email: "plain@example.com", name: "P", role: "", invitedBy: ownerId, adminEmails: ADMINS })).rejects.toBeInstanceOf(TeamInviteError);
    asOwner();
    const res = await inviteMember(IDLE, form({ name: "Owner", email: "owner@example.com" }));
    expect(res).toMatchObject({ status: "error" });
    expect(state.emails).toHaveLength(0);
  });
});

describe("invite → verify → password → profile → pending → approve → active", () => {
  let personId: string;
  let userId: string;

  it("accepting turns the Invited profile into a pending member with only the team role", async () => {
    const { token, personId: invitedId } = await inviteTeamMember(db, { email: "sadia@example.com", name: "Sadia Islam", role: "Writer", invitedBy: ownerId, adminEmails: ADMINS });
    const res = await acceptInvite({ auth, db, token, name: "Sadia Islam", password: PASSWORD });
    personId = res.personId;
    userId = res.userId;
    // The same row: no second profile.
    expect(personId).toBe(invitedId);
    expect(await person(personId)).toMatchObject({ status: "pending", visibility: "hidden", userId, role: "Writer" });
    const [u] = await db.select().from(users).where(eq(users.id, userId));
    // Opening the emailed link is the email verification.
    expect(u).toMatchObject({ email: "sadia@example.com", emailVerified: true });
    expect(await rolesOf(userId)).toEqual(["team"]);
    // Single use.
    await expect(acceptInvite({ auth, db, token, name: "Again", password: PASSWORD })).rejects.toMatchObject({ code: "invalid" });
  });

  it("a member never reaches admin, even with the admin role forced in", async () => {
    signIn(userId, "sadia@example.com", true);
    await expect(requireRole("admin", "/admin")).rejects.toBeInstanceOf(NotFoundError);
    await expect(inviteMember(IDLE, form({ name: "X", email: "x2@example.com" }))).rejects.toBeInstanceOf(NotFoundError);
    // Even a stray admin role row is not enough: the address is not on the allow-list.
    await db.insert(roles).values({ userId, role: "admin" });
    await expect(requireRole("admin", "/admin")).rejects.toBeInstanceOf(NotFoundError);
    await db.delete(roles).where(and(eq(roles.userId, userId), eq(roles.role, "admin")));
    expect((await requireRole("team", "/hub")).via).toBe("team");
  });

  it("the member sends a profile, the owner approves, and they are active and public", async () => {
    signIn(userId, "sadia@example.com");
    const saved = await saveMyProfile(
      IDLE,
      form({ intent: "submit", name: "Sadia Islam", handle: "sadia", role: "Writer", location: "Dhaka", bio: "Writes clear product copy.", focus: "Copy", visibility: "public" }),
    );
    expect(saved.status).toBe("ok");
    const pending = await person(personId);
    expect(pending.status).toBe("pending");
    expect((await dbListPeople(db)).some((x) => x.handle === "sadia")).toBe(false);

    asOwner();
    await expect(approveProfile(IDLE, form({ id: personId, pendingAt: pending.pendingAt!.toISOString() }))).rejects.toBeInstanceOf(RedirectError);
    expect(await person(personId)).toMatchObject({ status: "active", visibility: "public", handle: "sadia" });
    expect((await dbListPeople(db)).find((x) => x.handle === "sadia")?.listed).toBe(true);
  });

  it("suspend ends every session, blocks sign-in and hides the profile; reactivate undoes it", async () => {
    await passwordSignIn("sadia@example.com");
    await passwordSignIn("sadia@example.com");
    expect(await sessionsOf(userId)).toBe(2);

    asOwner();
    const res = await memberLifecycle(IDLE, form({ id: personId, intent: "suspend" }));
    expect(res.status).toBe("ok");
    const p = await person(personId);
    expect(p.status).toBe("active");
    expect(p.suspendedAt).toBeInstanceOf(Date);
    expect(await sessionsOf(userId)).toBe(0);
    await expect(passwordSignIn("sadia@example.com")).rejects.toThrow();
    expect(await sessionsOf(userId)).toBe(0);
    expect((await dbListPeople(db)).some((x) => x.handle === "sadia")).toBe(false);
    const [log] = await db.select().from(auditLog).where(and(eq(auditLog.action, "person.suspend"), eq(auditLog.entityId, personId)));
    expect(log.diff).toMatchObject({ sessionsEnded: 2, suspended: true });
    // A suspended member can't save their profile even with a session that somehow survived.
    signIn(userId, "sadia@example.com");
    expect(await saveMyProfile(IDLE, form({ intent: "draft", name: "S" }))).toMatchObject({ status: "error", message: "Your profile is closed." });
    // Suspending twice is refused.
    asOwner();
    expect(await memberLifecycle(IDLE, form({ id: personId, intent: "suspend" }))).toMatchObject({ status: "error" });

    expect((await memberLifecycle(IDLE, form({ id: personId, intent: "reactivate" }))).status).toBe("ok");
    expect((await person(personId)).suspendedAt).toBeNull();
    await passwordSignIn("sadia@example.com");
    expect(await sessionsOf(userId)).toBe(1);
    expect((await dbListPeople(db)).some((x) => x.handle === "sadia")).toBe(true);
    expect(await rolesOf(userId)).toEqual(["team"]);
  });
});

describe("reject, archive, revoke", () => {
  it("rejects a pending member: archived, no role, no sessions, no sign-in", async () => {
    const { token, personId } = await inviteTeamMember(db, { email: "rej@example.com", name: "Rej", role: "", invitedBy: ownerId, adminEmails: ADMINS });
    const { userId } = await acceptInvite({ auth, db, token, name: "Rej", password: PASSWORD });
    await passwordSignIn("rej@example.com");
    asOwner();
    expect((await memberLifecycle(IDLE, form({ id: personId, intent: "reject" }))).status).toBe("ok");
    expect(await person(personId)).toMatchObject({ status: "archived", visibility: "hidden" });
    expect(await rolesOf(userId)).toEqual([]);
    expect(await sessionsOf(userId)).toBe(0);
    await expect(passwordSignIn("rej@example.com")).rejects.toThrow();
    // Reject only applies to pending members.
    const m = await activeMember("act@example.com", "Act One");
    expect(await memberLifecycle(IDLE, form({ id: m.personId, intent: "reject" }))).toMatchObject({ status: "error" });
  });

  it("revokes an invite: the link dies and the profile is archived, not deleted", async () => {
    const { token, personId } = await inviteTeamMember(db, { email: "rev@example.com", name: "Rev", role: "", invitedBy: ownerId, adminEmails: ADMINS });
    asOwner();
    expect((await memberLifecycle(IDLE, form({ id: personId, intent: "revoke" }))).status).toBe("ok");
    expect(await person(personId)).toMatchObject({ status: "archived", userId: null });
    await expect(acceptInvite({ auth, db, token, name: "Rev", password: PASSWORD })).rejects.toMatchObject({ code: "invalid" });
    // Never joined: there is no account to reactivate, but a new invite reuses the profile.
    expect(await memberLifecycle(IDLE, form({ id: personId, intent: "reactivate" }))).toMatchObject({ status: "error" });
    const again = await inviteTeamMember(db, { email: "rev@example.com", name: "Rev", role: "", invitedBy: ownerId, adminEmails: ADMINS });
    expect(again.personId).toBe(personId);
    expect((await person(personId)).status).toBe("invited");
  });

  it("revokes a member's access: former, no role, signed out; reactivate brings them back", async () => {
    const m = await activeMember("gone@example.com", "Gone Member");
    asOwner();
    expect((await memberLifecycle(IDLE, form({ id: m.personId, intent: "revoke" }))).status).toBe("ok");
    const p = await person(m.personId);
    expect(p.status).toBe("former");
    expect(p.leftOn).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(await rolesOf(m.userId)).toEqual([]);
    expect(await sessionsOf(m.userId)).toBe(0);
    signIn(m.userId, "gone@example.com");
    await expect(requireRole("team", "/hub")).rejects.toBeInstanceOf(NotFoundError);

    asOwner();
    expect((await memberLifecycle(IDLE, form({ id: m.personId, intent: "reactivate" }))).status).toBe("ok");
    expect(await person(m.personId)).toMatchObject({ status: "active", leftOn: null });
    expect(await rolesOf(m.userId)).toEqual(["team"]);
  });

  it("archives a member and keeps the row", async () => {
    const m = await activeMember("arch@example.com", "Arch Member");
    asOwner();
    expect((await memberLifecycle(IDLE, form({ id: m.personId, intent: "archive" }))).status).toBe("ok");
    expect(await person(m.personId)).toMatchObject({ status: "archived", visibility: "hidden", userId: m.userId });
    expect(await rolesOf(m.userId)).toEqual([]);
    expect(await sessionsOf(m.userId)).toBe(0);
    await expect(passwordSignIn("arch@example.com")).rejects.toThrow();
    expect((await dbListPeople(db)).some((x) => x.name === "Arch Member")).toBe(false);
  });

  it("refuses the founder and owner-linked profiles", async () => {
    const [founder] = await db.insert(people).values({ handle: "founder-x", name: "Founder", isFounder: true }).returning();
    await expect(applyLifecycle(db, { personId: founder.id, action: "suspend", actorId: ownerId })).rejects.toBeInstanceOf(LifecycleError);
    const [linked] = await db.insert(people).values({ handle: "owner-profile", name: "Owner profile", userId: ownerId }).returning();
    await expect(applyLifecycle(db, { personId: linked.id, action: "suspend", actorId: ownerId })).rejects.toBeInstanceOf(LifecycleError);
    expect(await sessionsOf(ownerId)).toBe(0);
    expect(await rolesOf(ownerId)).toEqual(["admin"]);
  });
});

describe("the edit form keeps access in step with the status", () => {
  const base = (p: typeof people.$inferSelect, status: string) =>
    form({ id: p.id, name: p.name, handle: p.handle, role: p.role, discipline: p.discipline, location: p.location, bio: p.bio, visibility: p.visibility, status });

  it("on leave keeps the hub; archived removes it; active gives it back", async () => {
    const m = await activeMember("leave@example.com", "Leave Member");
    asOwner();
    const first = await savePerson(IDLE, base(await person(m.personId), "on_leave"));
    expect(first).toMatchObject({ status: "ok" });
    expect(await rolesOf(m.userId)).toEqual(["team"]);
    expect(await sessionsOf(m.userId)).toBe(1);
    // Still on the public site while on leave.
    expect((await dbListPeople(db)).some((x) => x.name === "Leave Member")).toBe(true);

    expect((await savePerson(IDLE, base(await person(m.personId), "archived"))).status).toBe("ok");
    expect(await rolesOf(m.userId)).toEqual([]);
    expect(await sessionsOf(m.userId)).toBe(0);

    expect((await savePerson(IDLE, base(await person(m.personId), "active"))).status).toBe("ok");
    expect(await rolesOf(m.userId)).toEqual(["team"]);
  });

  it("can't set Invited or Pending by hand, or move an invited person without the invite flow", async () => {
    const m = await activeMember("hand@example.com", "Hand Member");
    asOwner();
    expect(await savePerson(IDLE, base(await person(m.personId), "invited"))).toMatchObject({ status: "error" });
    expect(await savePerson(IDLE, base(await person(m.personId), "pending"))).toMatchObject({ status: "error" });
    const inv = await inviteTeamMember(db, { email: "inv-only@example.com", name: "Inv Only", role: "", invitedBy: ownerId, adminEmails: ADMINS });
    expect(await savePerson(IDLE, base(await person(inv.personId), "active"))).toMatchObject({ status: "error" });
  });

  it("a new link can be sent to an invited person only", async () => {
    asOwner();
    const inv = await inviteTeamMember(db, { email: "resend@example.com", name: "Resend", role: "QA", invitedBy: ownerId, adminEmails: ADMINS });
    const res = await resendMemberInvite(IDLE, form({ id: inv.personId }));
    expect(res.status).toBe("ok");
    const fresh = tokenFrom(res.status === "ok" ? res.message : "");
    expect(fresh).not.toBe(inv.token);
    await expect(acceptInvite({ auth, db, token: inv.token, name: "Resend", password: PASSWORD })).rejects.toMatchObject({ code: "invalid" });
    const m = await activeMember("resend2@example.com", "Resend Two");
    expect(await resendMemberInvite(IDLE, form({ id: m.personId }))).toMatchObject({ status: "error" });
  });
});

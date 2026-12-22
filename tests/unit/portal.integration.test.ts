import { and, eq } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import { createAuth, issueSignInLink, type Auth } from "@/lib/auth/config";
import { createPgliteDb, type Db } from "@/lib/db/client";
import { migratePglite } from "@/lib/db/migrate";
import { accounts, clientInvites, clients, invoices, projects, roles, sessions, users } from "@/lib/db/schema";
import type { SendEmailInput } from "@/lib/email";
import {
  acceptClientInvite,
  createClientInvite,
  findClientInvite,
  portalStatus,
  portalView,
  PortalInviteError,
  removePortalAccess,
  revokeClientInvite,
  setClientProjects,
} from "@/modules/portal/invites";

// Client portal on in-memory Postgres (PGlite) with the real Better Auth instance.
const outbox: SendEmailInput[] = [];
let db: Db;
let auth: Auth;
let acme: string;
let other: string;

/** What the public "Client login" link checks (qa-public's getClientPortalOpen reads the same). */
async function anyClientAccount(d: Db) {
  return (await d.select({ u: roles.userId }).from(roles).where(eq(roles.role, "client")).limit(1)).length > 0;
}

async function newClient(name: string, email: string) {
  const [c] = await db.insert(clients).values({ name, email, company: `${name} Ltd` }).returning();
  return c.id;
}

async function invoice(clientId: string, number: string, status: "draft" | "sent" | "paid") {
  await db.insert(invoices).values({
    number,
    ref: `ref${number.replace(/\W/g, "").toLowerCase()}`.padEnd(24, "x"),
    clientId,
    title: `Work ${number}`,
    status,
    currency: "USD",
    totalMinor: 10000,
    paidMinor: status === "paid" ? 10000 : 0,
    issueDate: "2026-12-01",
    dueDate: "2026-12-15",
    lineItems: [],
  } as never);
}

beforeAll(async () => {
  const pg = createPgliteDb();
  await migratePglite(pg.client);
  db = pg.db;
  auth = createAuth({
    db,
    secret: "p".repeat(40),
    baseURL: "http://localhost:3000",
    adminEmails: ["owner@example.com"],
    sendEmail: async (m) => void outbox.push(m),
    production: false,
  });
  acme = await newClient("Acme", "Billing@Acme.example");
  other = await newClient("Other", "billing@other.example");
  await invoice(acme, "SX-1001", "sent");
  await invoice(acme, "SX-1002", "draft");
  await invoice(other, "SX-2001", "sent");
});

describe("portal invites", () => {
  it("are single use, hashed and expire after 72 hours", async () => {
    const now = new Date("2026-12-22T00:00:00Z");
    const { token, invite } = await createClientInvite(db, { clientId: acme, invitedBy: null }, now);
    expect(invite.tokenHash).not.toContain(token);
    expect(invite.email).toBe("billing@acme.example");
    expect(invite.expiresAt.getTime() - now.getTime()).toBe(72 * 3600 * 1000);
    expect((await findClientInvite(db, token, now))?.state).toBe("open");
    expect((await findClientInvite(db, token, new Date(now.getTime() + 73 * 3600 * 1000)))?.state).toBe("expired");
    // A new invite revokes the open one.
    const second = await createClientInvite(db, { clientId: acme, invitedBy: null }, now);
    expect((await findClientInvite(db, token, now))?.state).toBe("revoked");
    await revokeClientInvite(db, second.invite.id, now);
  });

  it("accepting makes a passwordless client account tied to that client, once", async () => {
    expect(await anyClientAccount(db)).toBe(false);
    const { token } = await createClientInvite(db, { clientId: acme, invitedBy: null });
    const res = await acceptClientInvite({ auth, db, token });
    expect(res.newAccount).toBe(true);
    expect(res.email).toBe("billing@acme.example");
    const roleRows = await db.select().from(roles).where(eq(roles.userId, res.userId));
    expect(roleRows.map((r) => r.role)).toEqual(["client"]);
    expect(await db.select().from(accounts).where(eq(accounts.userId, res.userId))).toHaveLength(0); // no password
    const [c] = await db.select().from(clients).where(eq(clients.id, acme));
    expect(c.userId).toBe(res.userId);
    expect(await anyClientAccount(db)).toBe(true);
    await expect(acceptClientInvite({ auth, db, token })).rejects.toBeInstanceOf(PortalInviteError);
    expect((await portalStatus(db, acme)).account?.email).toBe("billing@acme.example");
  });

  it("the portal shows only that client's issued invoices and linked projects", async () => {
    const [u] = await db.select().from(users).where(eq(users.email, "billing@acme.example"));
    const [p1] = await db.insert(projects).values({ slug: "acme-site", title: "Acme site", practice: "web", status: "published" }).returning();
    const [p2] = await db.insert(projects).values({ slug: "other-site", title: "Other site", practice: "web", status: "published" }).returning();
    await setClientProjects(db, acme, [p1.id]);
    await setClientProjects(db, other, [p2.id]);
    const view = await portalView(db, u.id);
    expect(view.clients.map((c) => c.id)).toEqual([acme]);
    expect(view.invoices.map((i) => i.number)).toEqual(["SX-1001"]); // no draft, no other client's
    expect(view.projects.map((p) => p.title)).toEqual(["Acme site"]);
  });

  it("an invite for an existing account links it instead of making a new one", async () => {
    const ctx = await auth.$context;
    const existing = await ctx.internalAdapter.createUser({ email: "billing@other.example", name: "Other", emailVerified: true }, { method: "admin" });
    await db.insert(roles).values({ userId: existing.id, role: "team" });
    const { token } = await createClientInvite(db, { clientId: other, invitedBy: null });
    const res = await acceptClientInvite({ auth, db, token });
    expect(res).toMatchObject({ userId: existing.id, newAccount: false });
    const roleRows = await db.select({ r: roles.role }).from(roles).where(eq(roles.userId, existing.id));
    expect(roleRows.map((r) => r.r).sort()).toEqual(["client", "team"]);
    // Removing portal access keeps their other role and their sessions.
    const done = await removePortalAccess(db, other);
    expect(done).toMatchObject({ roleRemoved: true, sessionsEnded: 0 });
    expect((await db.select({ r: roles.role }).from(roles).where(eq(roles.userId, existing.id))).map((r) => r.r)).toEqual(["team"]);
  });

  it("a failed step undoes the new account and reopens the invite", async () => {
    const id = await newClient("Broken", "broken@example.com");
    const { token, invite } = await createClientInvite(db, { clientId: id, invitedBy: null });
    const failing = new Proxy(db, {
      get(target, prop, recv) {
        if (prop === "update") {
          return (table: unknown) => {
            if (table === clients) throw new Error("boom");
            return target.update(table as never);
          };
        }
        return Reflect.get(target, prop, recv);
      },
    }) as Db;
    await expect(acceptClientInvite({ auth, db: failing, token })).rejects.toThrow("boom");
    expect(await db.select().from(users).where(eq(users.email, "broken@example.com"))).toHaveLength(0);
    const [row] = await db.select().from(clientInvites).where(eq(clientInvites.id, invite.id));
    expect(row.acceptedAt).toBeNull();
    expect((await findClientInvite(db, token))?.state).toBe("open");
  });

  it("archived clients can't be invited", async () => {
    const id = await newClient("Gone", "gone@example.com");
    await db.update(clients).set({ archivedAt: new Date() }).where(eq(clients.id, id));
    await expect(createClientInvite(db, { clientId: id, invitedBy: null })).rejects.toMatchObject({ code: "archived" });
  });
});

describe("server-issued sign-in link", () => {
  it("is a Better Auth magic link that signs the client in once, with nothing emailed", async () => {
    outbox.length = 0;
    const url = await issueSignInLink(auth, "billing@acme.example", "/portal");
    expect(outbox).toHaveLength(0);
    expect(url).toMatch(/\/api\/auth\/magic-link\/verify\?token=/);
    const token = new URL(url!).searchParams.get("token")!;
    const [u] = await db.select().from(users).where(eq(users.email, "billing@acme.example"));
    const before = (await db.select().from(sessions).where(eq(sessions.userId, u.id))).length;
    await auth.api.magicLinkVerify({ query: { token }, headers: new Headers() });
    expect(await db.select().from(sessions).where(eq(sessions.userId, u.id))).toHaveLength(before + 1);
    await expect(auth.api.magicLinkVerify({ query: { token }, headers: new Headers() })).rejects.toBeTruthy();
  });

  it("gives no link for an owner or a two-factor account", async () => {
    expect(await issueSignInLink(auth, "owner@example.com", "/portal")).toBeNull();
    const ctx = await auth.$context;
    const u = await ctx.internalAdapter.createUser({ email: "2fa-client@example.com", name: "2FA", emailVerified: true }, { method: "admin" });
    await db.update(users).set({ twoFactorEnabled: true }).where(eq(users.id, u.id));
    expect(await issueSignInLink(auth, "2fa-client@example.com", "/portal")).toBeNull();
  });

  it("a magic-link request from outside still gets an email, even with made-up metadata", async () => {
    outbox.length = 0;
    await auth.api.signInMagicLink({ body: { email: "billing@acme.example", metadata: { serverLink: "guess" } }, headers: new Headers() });
    expect(outbox).toHaveLength(1);
  });
});

describe("removing the last portal link", () => {
  it("drops the client role and ends the sessions of a client-only account", async () => {
    const [u] = await db.select().from(users).where(eq(users.email, "billing@acme.example"));
    expect((await db.select().from(sessions).where(eq(sessions.userId, u.id))).length).toBeGreaterThan(0);
    const done = await removePortalAccess(db, acme);
    expect(done).toMatchObject({ roleRemoved: true });
    expect(await db.select().from(roles).where(and(eq(roles.userId, u.id), eq(roles.role, "client")))).toHaveLength(0);
    expect(await db.select().from(sessions).where(eq(sessions.userId, u.id))).toHaveLength(0);
    expect((await portalView(db, u.id)).invoices).toHaveLength(0);
    expect(await anyClientAccount(db)).toBe(false);
  });
});

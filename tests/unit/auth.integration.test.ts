import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import { AdminGrantError, grantAdmin } from "@/lib/auth/admin";
import { createAuth, type Auth } from "@/lib/auth/config";
import { getUserRoles } from "@/lib/auth/queries";
import { createPgliteDb, type Db } from "@/lib/db/client";
import { migratePglite } from "@/lib/db/migrate";
import { auditLog, roles, sessions, users } from "@/lib/db/schema";
import type { SendEmailInput } from "@/lib/email";

// Real Better Auth + real migrations on in-memory Postgres (PGlite). No network, no cloud DB.
const ADMINS = ["owner@example.com"];
const PASSWORD = "correct-horse-battery-staple";
const outbox: SendEmailInput[] = [];
let db: Db;
let auth: Auth;

beforeAll(async () => {
  const pg = createPgliteDb();
  await migratePglite(pg.client);
  db = pg.db;
  auth = createAuth({
    db,
    secret: "t".repeat(40),
    baseURL: "http://localhost:3000",
    adminEmails: ADMINS,
    sendEmail: async (m) => void outbox.push(m),
    production: false,
  });
});

describe("migrations", () => {
  it("create the auth and public schemas, and drop the archived work schema (D-024)", async () => {
    const pg = createPgliteDb();
    await migratePglite(pg.client);
    const { rows } = await pg.client.query<{ nspname: string }>(
      "select nspname from pg_namespace where nspname in ('auth','public','work') order by 1",
    );
    expect(rows.map((r) => r.nspname)).toEqual(["auth", "public"]);
  });
});

describe("admin grant (CLI path)", () => {
  it("refuses emails not on ADMIN_EMAILS", async () => {
    await expect(
      grantAdmin({ auth, db, adminEmails: ADMINS, email: "someone@example.com", password: PASSWORD }),
    ).rejects.toBeInstanceOf(AdminGrantError);
  });

  it("refuses short passwords", async () => {
    await expect(
      grantAdmin({ auth, db, adminEmails: ADMINS, email: "owner@example.com", password: "short" }),
    ).rejects.toThrow(/12/);
  });

  it("creates the admin with a password, role row and audit entry", async () => {
    const res = await grantAdmin({ auth, db, adminEmails: ADMINS, email: "Owner@Example.com", password: PASSWORD });
    expect(res.created).toBe(true);
    expect(await getUserRoles(db, res.userId)).toEqual(["admin"]);
    const [u] = await db.select().from(users).where(eq(users.id, res.userId));
    expect(u.email).toBe("owner@example.com");
    expect(u.twoFactorEnabled).toBe(false);
    const audits = await db.select().from(auditLog).where(eq(auditLog.entityId, res.userId));
    expect(audits[0]?.action).toBe("role.grant");
  });

  it("is idempotent", async () => {
    const again = await grantAdmin({ auth, db, adminEmails: ADMINS, email: "owner@example.com" });
    expect(again.created).toBe(false);
    const rows = await db.select().from(roles).where(eq(roles.userId, again.userId));
    expect(rows).toHaveLength(1);
  });
});

describe("Better Auth", () => {
  it("signs the admin in with email + password and stores the session in Postgres", async () => {
    const res = await auth.api.signInEmail({ body: { email: "owner@example.com", password: PASSWORD } });
    expect(res.user.email).toBe("owner@example.com");
    expect(res.token).toBeTruthy();
  });

  it("rejects a wrong password", async () => {
    await expect(auth.api.signInEmail({ body: { email: "owner@example.com", password: "wrong-password-123" } })).rejects.toThrow();
  });

  it("has public sign-up disabled", async () => {
    await expect(
      auth.api.signUpEmail({ body: { email: "new@example.com", password: PASSWORD, name: "New" } }),
    ).rejects.toThrow();
  });

  it("never emails a magic link to an admin address (password + TOTP only)", async () => {
    outbox.length = 0;
    await auth.api.signInMagicLink({ body: { email: "owner@example.com" }, headers: new Headers() });
    expect(outbox).toHaveLength(0);
  });

  it("emails a magic link to an existing non-admin user (stub sender in dev)", async () => {
    const ctx = await auth.$context;
    await ctx.internalAdapter.createUser({ email: "member@example.com", name: "Member", emailVerified: true }, { method: "admin" });
    outbox.length = 0;
    await auth.api.signInMagicLink({ body: { email: "member@example.com" }, headers: new Headers() });
    expect(outbox).toHaveLength(1);
    expect(outbox[0].to).toBe("member@example.com");
    expect(outbox[0].template).toBe("magic-link");
    expect(outbox[0].template === "magic-link" && outbox[0].props.url).toMatch(/\/api\/auth\/magic-link\/verify\?token=/);
  });

  it("a member with two-factor on can't sign in with a magic link (QA)", async () => {
    const ctx = await auth.$context;
    const u = await ctx.internalAdapter.createUser({ email: "twofa@example.com", name: "2FA", emailVerified: true }, { method: "admin" });
    outbox.length = 0;
    // A link sent before two-factor was turned on...
    await auth.api.signInMagicLink({ body: { email: "twofa@example.com" }, headers: new Headers() });
    const url = outbox[0]?.template === "magic-link" ? String(outbox[0].props.url) : "";
    const token = new URL(url).searchParams.get("token") ?? "";
    await db.update(users).set({ twoFactorEnabled: true }).where(eq(users.id, u.id));
    // ...no longer signs them in, and no new link is sent.
    const before = await db.select().from(sessions).where(eq(sessions.userId, u.id));
    await auth.api.magicLinkVerify({ query: { token }, headers: new Headers() }).catch(() => undefined);
    expect(await db.select().from(sessions).where(eq(sessions.userId, u.id))).toHaveLength(before.length);
    outbox.length = 0;
    await auth.api.signInMagicLink({ body: { email: "twofa@example.com" }, headers: new Headers() });
    expect(outbox).toHaveLength(0);
  });
});

import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { createAuth } from "@/lib/auth/config";
import { createPgliteDb } from "@/lib/db/client";
import { migratePglite } from "@/lib/db/migrate";
import { setUpDatabase, shouldSetUpDatabase } from "@/lib/db/preview-setup";
import { accounts, auditLog, roles, services, users } from "@/lib/db/schema";
import type { SendEmailInput } from "@/lib/email";
import { PRACTICES } from "@/modules/services/content";

const URL = "postgresql://u:p@ep-x-pooler.us-east-1.aws.neon.tech/neondb?sslmode=require";

describe("shouldSetUpDatabase (D-014)", () => {
  it.each<[Record<string, string>, boolean]>([
    [{ VERCEL_ENV: "preview", DATABASE_URL: URL }, true],
    [{ VERCEL_ENV: "production", DATABASE_URL: URL }, false],
    [{ VERCEL_ENV: "development", DATABASE_URL: URL }, false],
    [{ DATABASE_URL: URL }, false],
    [{ VERCEL_ENV: "preview" }, false],
    [{ VERCEL_ENV: "preview", DATABASE_URL: "" }, false],
    [{ VERCEL_ENV: "preview", DATABASE_URL: "file:./x" }, false],
  ])("%j -> %s", (env, expected) => expect(shouldSetUpDatabase(env)).toBe(expected));
});

describe("setUpDatabase", () => {
  it("migrates, seeds and bootstraps admins idempotently; the admin sets a first password by reset link", async () => {
    const pg = createPgliteDb();
    const outbox: SendEmailInput[] = [];
    const admins = ["owner@example.com"];
    const auth = createAuth({
      db: pg.db,
      secret: "s".repeat(40),
      baseURL: "http://localhost:3000",
      adminEmails: admins,
      sendEmail: async (m) => void outbox.push(m),
      production: false,
    });
    const run = () => setUpDatabase({ db: pg.db, auth, adminEmails: admins, migrate: () => migratePglite(pg.client) });

    const first = await run();
    expect(first.admins).toEqual([{ email: "owner@example.com", created: true }]);
    expect(first.seed.services.inserted).toBe(PRACTICES.length);
    const second = await run();
    expect(second.admins[0].created).toBe(false);
    expect(second.seed).toEqual({});
    expect(await pg.db.select().from(services)).toHaveLength(PRACTICES.length);

    // A sample row the owner deleted stays deleted on the next build.
    await pg.db.delete(services).where(eq(services.slug, PRACTICES[0].slug));
    await run();
    expect(await pg.db.select().from(services)).toHaveLength(PRACTICES.length - 1);

    const [user] = await pg.db.select().from(users).where(eq(users.email, "owner@example.com"));
    expect(await pg.db.select().from(roles).where(eq(roles.userId, user.id))).toHaveLength(1);
    expect(await pg.db.select().from(accounts).where(eq(accounts.userId, user.id))).toHaveLength(0);
    expect(await pg.db.select().from(auditLog).where(eq(auditLog.entityId, user.id))).toHaveLength(1);

    // No password yet: sign-in fails until the reset link is used.
    await expect(auth.api.signInEmail({ body: { email: "owner@example.com", password: "a-long-new-password" } })).rejects.toThrow();
    await auth.api.requestPasswordReset({ body: { email: "owner@example.com", redirectTo: "/reset-password" } });
    const sent = outbox.at(-1);
    expect(sent?.template).toBe("password-reset");
    const link = String((sent?.props as { url?: string })?.url ?? "");
    const token = link.match(/reset-password\/([^?]+)/)?.[1];
    expect(token).toBeTruthy();
    await auth.api.resetPassword({ body: { newPassword: "a-long-new-password", token: token! } });
    const res = await auth.api.signInEmail({ body: { email: "owner@example.com", password: "a-long-new-password" } });
    expect(res.user.email).toBe("owner@example.com");
    // The link works once.
    await expect(auth.api.resetPassword({ body: { newPassword: "another-long-password", token: token! } })).rejects.toThrow();
  });
});

describe("DATABASE_URL tidying", async () => {
  const { describeDbUrl, isPostgresUrl, normalizeDbUrl } = await import("@/lib/db/url");
  it("trims whitespace and one pair of quotes", () => {
    expect(normalizeDbUrl(`  "${URL}"\n`)).toBe(URL);
    expect(normalizeDbUrl(`'${URL}'`)).toBe(URL);
    expect(isPostgresUrl(` ${URL} `)).toBe(true);
    expect(shouldSetUpDatabase({ VERCEL_ENV: "preview", DATABASE_URL: `"${URL}"` })).toBe(true);
  });
  it("describes bad values without echoing them", () => {
    const psql = `psql '${URL}'`;
    expect(isPostgresUrl(psql)).toBe(false);
    expect(describeDbUrl(psql)).toMatch(/^a psql command/);
    expect(describeDbUrl(psql)).not.toContain("neon.tech");
    expect(describeDbUrl("https://console.neon.tech/x")).toMatch(/^a https:\/\/ URL/);
    expect(describeDbUrl("ep-abc-pooler")).toMatch(/^not a URL/);
  });
});

import { beforeAll, describe, expect, it } from "vitest";
import { createPgliteDb, type Db } from "@/lib/db/client";
import { migratePglite } from "@/lib/db/migrate";
import { assistantUsage, emailLog, emailQueue, roles, sessions, users } from "@/lib/db/schema";
import { integrationStatus } from "@/modules/system/integrations";
import {
  adminAccess,
  adminAccounts,
  checkDatabase,
  compareMigrations,
  cronHealth,
  deviceLabel,
  shortIp,
  emailBacklog,
  lastCronRun,
  migrationStatus,
  recentErrors,
  recentSignIns,
  recordCronRun,
} from "@/modules/system/queries";
import journal from "../../drizzle/meta/_journal.json";

describe("integration status", () => {
  const secrets = {
    RESEND_API_KEY: "re_live_SECRET_VALUE_1",
    RESEND_WEBHOOK_SECRET: "whsec_SECRETVALUE2",
    CLOUDINARY_API_KEY: "CLOUDKEY_SECRET_3",
    CLOUDINARY_API_SECRET: "CLOUDSECRET_SECRET_4",
    CLOUDFLARE_AI_ACCOUNT_ID: "a".repeat(32),
    CLOUDFLARE_AI_API_TOKEN: "CF_TOKEN_SECRET_5",
    CRON_SECRET: "CRON_SECRET_VALUE_6",
    GOOGLE_CLIENT_ID: "GOOGLE_ID_SECRET_7",
    GOOGLE_CLIENT_SECRET: "GOOGLE_SECRET_8",
    TURNSTILE_SECRET_KEY: "TURNSTILE_SECRET_9",
    NEXT_PUBLIC_TURNSTILE_SITE_KEY: "TURNSTILE_SITE_10",
  };
  const byId = (e: Record<string, string | undefined>) => Object.fromEntries(integrationStatus(e).map((i) => [i.id, i]));

  it("never puts a value into the result", () => {
    const out = JSON.stringify(integrationStatus({ ...secrets, VERCEL: "1", VERCEL_ENV: "production", PORTFOLIO_SUBDOMAINS: "on" }));
    for (const value of Object.values(secrets)) expect(out).not.toContain(value);
  });

  it("everything on when fully set up on production", () => {
    const s = byId({ ...secrets, VERCEL: "1", VERCEL_ENV: "production", PORTFOLIO_SUBDOMAINS: "on" });
    expect(Object.values(s).map((i) => [i.id, i.state])).toEqual([
      ["resend", "on"],
      ["cloudinary", "on"],
      ["assistant", "on"],
      ["portfolio-worker", "on"],
      ["bot-protection", "on"],
      ["cron", "on"],
      ["google", "on"],
    ]);
    expect(s["bot-protection"].detail).toMatch(/Turnstile/);
  });

  it("names what is missing", () => {
    const s = byId({ RESEND_API_KEY: "x", CLOUDINARY_API_KEY: "x", GOOGLE_CLIENT_ID: "x" });
    expect(s.resend).toMatchObject({ state: "partial", detail: expect.stringMatching(/RESEND_WEBHOOK_SECRET is missing/) });
    expect(s.cloudinary.state).toBe("partial");
    expect(s.google.state).toBe("partial");
    expect(s.cron).toMatchObject({ state: "off", detail: expect.stringMatching(/CRON_SECRET is missing/) });
    expect(s.assistant.state).toBe("off");
    expect(s["portfolio-worker"].state).toBe("off");
    expect(s["bot-protection"]).toMatchObject({ state: "off", detail: expect.stringMatching(/production only/) });
  });

  it("BotID covers production without Turnstile; subdomains wait for production", () => {
    const s = byId({ VERCEL: "1", VERCEL_ENV: "preview", PORTFOLIO_SUBDOMAINS: "on" });
    expect(s["portfolio-worker"].state).toBe("partial");
    expect(byId({ VERCEL: "1", VERCEL_ENV: "production" })["bot-protection"]).toMatchObject({ state: "on", detail: expect.stringMatching(/BotID/) });
  });

  it("the local email sink is not Resend", () => {
    expect(byId({ EMAIL_SINK: "1" }).resend).toMatchObject({ state: "partial", detail: expect.stringMatching(/local sink/) });
    expect(byId({ EMAIL_SINK: "1", VERCEL: "1" }).resend.state).toBe("off");
  });

  it("a half-configured assistant says why", () => {
    expect(byId({ ASSISTANT_PROVIDER: "cloudflare" }).assistant).toMatchObject({ state: "partial", detail: expect.stringMatching(/both needed/) });
  });
});

describe("migration comparison", () => {
  const entries = [
    { idx: 0, when: 100, tag: "0000_init" },
    { idx: 1, when: 200, tag: "0001_next" },
    { idx: 2, when: 300, tag: "0002_last" },
  ];
  it("up to date", () => {
    expect(compareMigrations(entries, [100, 200, 300])).toMatchObject({ applied: 3, shipped: 3, latestTag: "0002_last", pending: [], ahead: false });
  });
  it("pending", () => {
    expect(compareMigrations(entries, [100])).toMatchObject({ latestTag: "0000_init", pending: ["0001_next", "0002_last"], ahead: false });
  });
  it("ahead of this build", () => {
    expect(compareMigrations(entries, [100, 200, 300, 400])).toMatchObject({ latestTag: "unknown to this build", pending: [], ahead: true });
  });
  it("empty database", () => {
    expect(compareMigrations(entries, [])).toMatchObject({ latestTag: null, pending: ["0000_init", "0001_next", "0002_last"] });
  });
});

describe("cron health and devices", () => {
  const now = Date.parse("2026-12-22T12:00:00Z");
  it("cron", () => {
    expect(cronHealth(null, now)).toBe("never");
    expect(cronHealth({ at: "2026-12-22T03:00:00Z", ok: true, ms: 1, summary: "" }, now)).toBe("ok");
    expect(cronHealth({ at: "2026-12-22T03:00:00Z", ok: false, ms: 1, summary: "" }, now)).toBe("failed");
    expect(cronHealth({ at: "2026-12-20T03:00:00Z", ok: true, ms: 1, summary: "" }, now)).toBe("stale");
  });
  it("device labels", () => {
    expect(deviceLabel("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36")).toBe(
      "Chrome on macOS",
    );
    expect(deviceLabel("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1")).toBe(
      "Safari on iOS",
    );
    expect(deviceLabel("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36 Edg/131.0")).toBe(
      "Edge on Windows",
    );
    expect(deviceLabel("curl/8.4.0")).toBe("Script");
    expect(deviceLabel(null)).toBe("Unknown device");
  });
  it("short IPs", () => {
    expect(shortIp("0000:0000:0000:0000:0000:0000:0000:0001")).toBe("::1");
    expect(shortIp("2001:0db8:0000:0000:0000:ff00:0042:8329")).toBe("2001:db8::ff00:42:8329");
    expect(shortIp("203.0.113.7")).toBe("203.0.113.7");
    expect(shortIp("not:an:ip:")).toBe("not:an:ip:");
    expect(shortIp(null)).toBeNull();
  });
});

describe("system queries (real migrations)", () => {
  let db: Db;
  const owner = { email: "owner@example.com", id: "" };
  beforeAll(async () => {
    const pg = createPgliteDb();
    await migratePglite(pg.client);
    db = pg.db;
    const [u1, u2, u3] = await db
      .insert(users)
      .values([
        { name: "Owner", email: owner.email, twoFactorEnabled: true },
        { name: "No TOTP", email: "nototp@example.com", twoFactorEnabled: false },
        { name: "Stray", email: "stray@example.com", twoFactorEnabled: true },
      ])
      .returning({ id: users.id });
    owner.id = u1.id;
    await db.insert(roles).values([
      { userId: u1.id, role: "admin" },
      { userId: u2.id, role: "admin" },
      { userId: u3.id, role: "admin" },
    ]);
    await db.insert(sessions).values([
      {
        userId: u1.id,
        token: "SESSION_TOKEN_SECRET",
        expiresAt: new Date(Date.now() + 3_600_000),
        ipAddress: "203.0.113.7",
        userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Chrome/131.0 Safari/537.36",
      },
    ]);
    const [log] = await db
      .insert(emailLog)
      .values([
        { template: "invoice-reminder", category: "transactional", toHash: "h", toDomain: "example.com", status: "bounced", idempotencyKey: "k1", error: "hard_bounce" },
        { template: "welcome", category: "transactional", toHash: "h2", toDomain: "example.com", status: "queued", idempotencyKey: "k2" },
      ])
      .returning({ id: emailLog.id });
    await db.insert(emailQueue).values({ logId: log.id, template: "welcome", toAddress: "a@example.com", payload: {} as never, attempts: 2, lastError: "429" });
    await db.insert(assistantUsage).values({ day: "2026-12-22", llmErrors: 1, lastError: "quota", lastErrorAt: new Date() });
  });

  it("database and migrations", async () => {
    expect(await checkDatabase(db)).toMatchObject({ ok: true });
    const m = await migrationStatus(db);
    expect(m).toMatchObject({ applied: journal.entries.length, shipped: journal.entries.length, pending: [], ahead: false, latestTag: journal.entries.at(-1)?.tag });
  });

  it("owner accounts: each part of access is shown", async () => {
    const rows = await adminAccounts(db, ["owner@example.com", "nototp@example.com", "invited@example.com"]);
    const access = Object.fromEntries(rows.map((r) => [r.email, adminAccess(r).reason]));
    expect(access).toEqual({
      "invited@example.com": "On ADMIN_EMAILS, no account yet",
      "nototp@example.com": "Two-factor not set up",
      "owner@example.com": "Full access",
      "stray@example.com": "Admin role, but not on ADMIN_EMAILS",
    });
    expect(rows.find((r) => r.email === owner.email)?.lastActive).toBeInstanceOf(Date);
  });

  it("sign-ins never carry the session token", async () => {
    const list = await recentSignIns(db);
    expect(list).toEqual([expect.objectContaining({ email: owner.email, ip: "203.0.113.7", device: "Chrome on macOS" })]);
    expect(JSON.stringify(list)).not.toContain("SESSION_TOKEN_SECRET");
  });

  it("cron heartbeat round-trips and overwrites", async () => {
    expect(await lastCronRun(db)).toBeNull();
    await recordCronRun(db, { at: "2026-12-21T03:00:00.000Z", ok: true, ms: 900, summary: "first" });
    await recordCronRun(db, { at: "2026-12-22T03:00:00.000Z", ok: false, ms: 1200, summary: "second" });
    expect(await lastCronRun(db)).toEqual({ at: "2026-12-22T03:00:00.000Z", ok: false, ms: 1200, summary: "second" });
  });

  it("backlog and stored errors", async () => {
    expect(await emailBacklog(db)).toMatchObject({ waiting: 1, retrying: 1 });
    const errs = await recentErrors(db, { at: new Date().toISOString(), ok: false, ms: 1, summary: "Email queue failed (Error)." });
    expect(errs.map((e) => e.source).sort()).toEqual(["Assistant", "Daily cron", "Email", "Email queue"]);
    expect(errs.find((e) => e.source === "Email")?.message).toBe("invoice-reminder: bounced (hard_bounce)");
    expect(errs.find((e) => e.source === "Email queue")?.message).toBe("welcome: attempt 2 failed (429)");
  });
});

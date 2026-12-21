import { describe, expect, it } from "vitest";
import { EnvError, parseEnv } from "@/env";

const deployed = { NODE_ENV: "production", VERCEL: "1", VERCEL_ENV: "preview" } as const;
const secret = "s".repeat(40);

describe("parseEnv", () => {
  it("works locally with nothing set (PGlite + dev secret)", () => {
    const env = parseEnv({ NODE_ENV: "development" });
    expect(env.strict).toBe(false);
    expect(env.DATABASE_URL).toBeUndefined();
    expect(env.authSecret.length).toBeGreaterThanOrEqual(32);
    expect(env.ADMIN_EMAILS).toEqual([]);
    expect(env.PGLITE_DIR).toBe(".data/pglite");
  });

  it("normalises the admin allow-list", () => {
    const env = parseEnv({ ADMIN_EMAILS: " Hey@ShakilXVS.com , owner@example.com,," });
    expect(env.ADMIN_EMAILS).toEqual(["hey@shakilxvs.com", "owner@example.com"]);
  });

  it("rejects a malformed allow-list", () => {
    expect(() => parseEnv({ ADMIN_EMAILS: "not-an-email" })).toThrow(EnvError);
  });

  it("rejects a non-postgres DATABASE_URL", () => {
    expect(() => parseEnv({ DATABASE_URL: "mysql://x" })).toThrow(/DATABASE_URL/);
  });

  it("treats empty strings as unset", () => {
    expect(parseEnv({ DATABASE_URL: "", BETTER_AUTH_SECRET: "" }).DATABASE_URL).toBeUndefined();
  });

  it("fails clearly when deployed without required vars, naming them", () => {
    try {
      parseEnv({ ...deployed });
      expect.unreachable();
    } catch (e) {
      expect(e).toBeInstanceOf(EnvError);
      const msg = (e as Error).message;
      expect(msg).toMatch(/DATABASE_URL/);
      expect(msg).toMatch(/BETTER_AUTH_SECRET/);
      expect(msg).toMatch(/ADMIN_EMAILS/);
      expect(msg).not.toMatch(/RESEND_API_KEY/); // only required in production
    }
  });

  it("requires RESEND_API_KEY in production only", () => {
    const base = { ...deployed, DATABASE_URL: "postgres://u:p@h/db", BETTER_AUTH_SECRET: secret, ADMIN_EMAILS: "a@b.co" };
    expect(parseEnv(base).strict).toBe(true);
    expect(() => parseEnv({ ...base, VERCEL_ENV: "production" })).toThrow(/RESEND_API_KEY/);
  });

  it("is not strict during `next build`, so previews build with no secrets", () => {
    expect(parseEnv({ ...deployed, NEXT_PHASE: "phase-production-build" }).strict).toBe(false);
  });

  it("never echoes secret values in errors", () => {
    const leaked = "short-secret-value";
    try {
      parseEnv({ BETTER_AUTH_SECRET: leaked });
      expect.unreachable();
    } catch (e) {
      expect((e as Error).message).toMatch(/BETTER_AUTH_SECRET/);
      expect((e as Error).message).not.toContain(leaked);
    }
  });
});

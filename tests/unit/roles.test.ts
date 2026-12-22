import { describe, expect, it } from "vitest";
import { SESSION_MAX_AGE_MS, evaluateAccess, isAllowListedAdmin, safeNext, type AccessInput } from "@/lib/auth/roles";

const now = Date.UTC(2026, 11, 22);
const base: AccessInput = {
  required: "admin",
  user: { email: "owner@example.com", twoFactorEnabled: true },
  session: { createdAt: new Date(now - 60_000) },
  roles: ["admin"],
  adminEmails: ["owner@example.com"],
  now,
};

describe("evaluateAccess", () => {
  it("lets an allow-listed admin with 2FA into /admin", () => {
    expect(evaluateAccess(base)).toEqual({ ok: true, via: "admin" });
  });

  it("requires TOTP 2FA for admins", () => {
    expect(evaluateAccess({ ...base, user: { ...base.user, twoFactorEnabled: false } })).toEqual({
      ok: false,
      reason: "two-factor-required",
    });
  });

  it("refuses the admin role when the email is not allow-listed", () => {
    expect(evaluateAccess({ ...base, adminEmails: ["someone@else.com"] })).toEqual({ ok: false, reason: "forbidden" });
  });

  it("refuses team and client users in /admin", () => {
    expect(evaluateAccess({ ...base, roles: ["team"] }).ok).toBe(false);
    expect(evaluateAccess({ ...base, roles: ["client"] }).ok).toBe(false);
  });

  it("admits team to /hub and clients to /portal, not each other", () => {
    expect(evaluateAccess({ ...base, required: "team", roles: ["team"] })).toEqual({ ok: true, via: "team" });
    expect(evaluateAccess({ ...base, required: "client", roles: ["client"] })).toEqual({ ok: true, via: "client" });
    expect(evaluateAccess({ ...base, required: "client", roles: ["team"] }).ok).toBe(false);
  });

  it("lets a full admin into every area, still requiring 2FA", () => {
    expect(evaluateAccess({ ...base, required: "team" })).toEqual({ ok: true, via: "admin" });
    expect(
      evaluateAccess({ ...base, required: "client", user: { ...base.user, twoFactorEnabled: false } }),
    ).toEqual({ ok: false, reason: "two-factor-required" });
  });

  it("refuses sessions older than 7 days", () => {
    const old = { createdAt: new Date(now - SESSION_MAX_AGE_MS - 1) };
    expect(evaluateAccess({ ...base, session: old })).toEqual({ ok: false, reason: "session-too-old" });
  });

  it("matches allow-listed emails case-insensitively", () => {
    expect(isAllowListedAdmin(" Owner@Example.com ", ["owner@example.com"])).toBe(true);
  });
});

describe("safeNext", () => {
  it.each([
    ["/admin", "/admin"],
    ["/hub?tab=1", "/hub?tab=1"],
    ["https://evil.example", "/"],
    ["//evil.example", "/"],
    ["/\\evil.example", "/"],
    ["/\t/evil.example", "/"],
    ["/\n/evil.example", "/"],
    ["/a\\b", "/"],
    ["admin", "/"],
    [undefined, "/"],
  ])("%s -> %s", (input, expected) => {
    expect(safeNext(input)).toBe(expected);
  });
});

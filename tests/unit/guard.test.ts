import { beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  session: null as null | { user: { id: string; email: string; twoFactorEnabled: boolean }; session: { createdAt: Date } },
  roles: [] as string[],
}));

class RedirectError extends Error {
  constructor(public url: string) {
    super(`REDIRECT ${url}`);
  }
}
class NotFoundError extends Error {}

vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new RedirectError(url);
  },
  notFound: () => {
    throw new NotFoundError("NOT_FOUND");
  },
}));
vi.mock("@/lib/auth", () => ({ getAuth: () => ({ api: { getSession: async () => state.session } }) }));
vi.mock("@/lib/db", () => ({ getDb: () => ({}) }));
vi.mock("@/lib/auth/queries", () => ({ getUserRoles: async () => state.roles }));
vi.mock("@/env", () => ({ env: () => ({ ADMIN_EMAILS: ["owner@example.com"] }) }));

const { requireRole } = await import("@/lib/auth/guard");

function signedIn(email: string, roles: string[], twoFactorEnabled = true, ageMs = 1000) {
  state.session = { user: { id: "u1", email, twoFactorEnabled }, session: { createdAt: new Date(Date.now() - ageMs) } };
  state.roles = roles;
}

describe("requireRole", () => {
  beforeEach(() => {
    state.session = null;
    state.roles = [];
  });

  it("sends visitors without a session to sign-in with a return path", async () => {
    await expect(requireRole("admin", "/admin")).rejects.toMatchObject({ url: "/sign-in?next=%2Fadmin" });
  });

  it("returns the session for an allow-listed admin with 2FA", async () => {
    signedIn("owner@example.com", ["admin"]);
    const ctx = await requireRole("admin", "/admin");
    expect(ctx.via).toBe("admin");
    expect(ctx.user.email).toBe("owner@example.com");
  });

  it("sends an admin without 2FA to two-factor setup", async () => {
    signedIn("owner@example.com", ["admin"], false);
    await expect(requireRole("admin", "/admin")).rejects.toMatchObject({
      url: "/account/two-factor?next=%2Fadmin",
    });
  });

  it("404s a team member trying /admin (no hint the area exists)", async () => {
    signedIn("member@example.com", ["team"]);
    await expect(requireRole("admin", "/admin")).rejects.toBeInstanceOf(NotFoundError);
  });

  it("404s an admin-role row whose email is not allow-listed", async () => {
    signedIn("intruder@example.com", ["admin"]);
    await expect(requireRole("admin", "/admin")).rejects.toBeInstanceOf(NotFoundError);
  });

  it("admits team to /hub and clients to /portal", async () => {
    signedIn("member@example.com", ["team"]);
    await expect(requireRole("team", "/hub")).resolves.toMatchObject({ via: "team" });
    signedIn("client@example.com", ["client"]);
    await expect(requireRole("client", "/portal")).resolves.toMatchObject({ via: "client" });
    await expect(requireRole("team", "/hub")).rejects.toBeInstanceOf(NotFoundError);
  });

  it("expires sessions older than 7 days", async () => {
    signedIn("owner@example.com", ["admin"], true, 8 * 24 * 60 * 60 * 1000);
    await expect(requireRole("admin", "/admin")).rejects.toMatchObject({ url: "/sign-in?next=%2Fadmin&reason=expired" });
  });
});

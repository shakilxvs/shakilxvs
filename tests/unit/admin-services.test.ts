import { eq } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createPgliteDb, type Db } from "@/lib/db/client";
import { migratePglite } from "@/lib/db/migrate";
import { auditLog, roles, services, users } from "@/lib/db/schema";

// Real requireRole + real Postgres (in-memory PGlite). Only the session lookup and Next's
// request/cache APIs are stubbed, so authorization is checked the way production does it.
const state = vi.hoisted(() => {
  process.env.ADMIN_EMAILS = "owner@example.com";
  return {
    session: null as null | { user: { id: string; email: string; twoFactorEnabled: boolean }; session: { createdAt: Date } },
    tags: [] as string[],
    paths: [] as string[],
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
  updateTag: (t: string) => void state.tags.push(t),
  revalidateTag: (t: string) => void state.tags.push(t),
  revalidatePath: (p: string) => void state.paths.push(p),
  unstable_cache: (fn: () => unknown) => fn,
}));
vi.mock("@/lib/auth", () => ({ getAuth: () => ({ api: { getSession: async () => state.session } }) }));

const { setDb } = await import("@/lib/db");
const { saveService, moveService } = await import("@/modules/services/admin-actions");

let db: Db;
let ownerId: string;
let strangerId: string;

function form(fields: Record<string, string>) {
  const fd = new FormData();
  for (const [k, v] of Object.entries(fields)) fd.set(k, v);
  return fd;
}
const IDLE = { status: "idle" } as const;
const base = { name: "Motion Design", slug: "motion-design", pastel: "3", short: "Moving pictures.", headline: "Make it move", lead: "We animate." };

function signIn(id: string, email: string, twoFactorEnabled = true) {
  state.session = { user: { id, email, twoFactorEnabled }, session: { createdAt: new Date() } };
}

beforeAll(async () => {
  const pg = createPgliteDb();
  await migratePglite(pg.client);
  db = pg.db;
  setDb(db);
  const [owner] = await db.insert(users).values({ name: "Owner", email: "owner@example.com", twoFactorEnabled: true }).returning();
  const [stranger] = await db.insert(users).values({ name: "Client", email: "client@example.com" }).returning();
  ownerId = owner.id;
  strangerId = stranger.id;
  await db.insert(roles).values([
    { userId: ownerId, role: "admin" },
    { userId: strangerId, role: "client" },
  ]);
});

beforeEach(() => {
  state.session = null;
  state.tags = [];
  state.paths = [];
});

describe("authorization", () => {
  it("sends signed-out visitors to sign-in and writes nothing", async () => {
    await expect(saveService(IDLE, form(base))).rejects.toMatchObject({ url: "/sign-in?next=%2Fadmin%2Fservices" });
    expect(await db.select().from(services).where(eq(services.slug, base.slug))).toHaveLength(0);
  });

  it("returns 404 to signed-in non-admins and writes nothing", async () => {
    signIn(strangerId, "client@example.com");
    await expect(saveService(IDLE, form(base))).rejects.toBeInstanceOf(NotFoundError);
    await expect(moveService(crypto.randomUUID(), "up")).rejects.toBeInstanceOf(NotFoundError);
    expect(await db.select().from(services).where(eq(services.slug, base.slug))).toHaveLength(0);
    expect(await db.select().from(auditLog).where(eq(auditLog.actorId, strangerId))).toHaveLength(0);
  });

  it("sends an admin without two-factor to set it up", async () => {
    signIn(ownerId, "owner@example.com", false);
    await expect(saveService(IDLE, form(base))).rejects.toMatchObject({ url: expect.stringContaining("/account/two-factor") });
  });
});

describe("saveService", () => {
  it("creates a draft, audits it and leaves the public cache alone", async () => {
    signIn(ownerId, "owner@example.com");
    const res = await saveService(IDLE, form({ ...base, includes: JSON.stringify([{ title: "Logo stings", text: "Five seconds." }]), tools: "After Effects\nRive" }));
    expect(res).toMatchObject({ status: "ok", redirectTo: expect.stringMatching(/^\/admin\/services\/[0-9a-f-]{36}$/) });
    const [row] = await db.select().from(services).where(eq(services.slug, base.slug));
    expect(row).toMatchObject({ status: "draft", name: "Motion Design", pastel: 3, tools: ["After Effects", "Rive"], updatedBy: ownerId });
    expect(row.includes).toEqual([{ title: "Logo stings", text: "Five seconds." }]);
    const [a] = await db.select().from(auditLog).where(eq(auditLog.entityId, row.id));
    expect(a).toMatchObject({ action: "service.create", entity: "service", actorId: ownerId, userAgent: "vitest" });
    expect(state.tags).toEqual([]);
  });

  it("publishes and revalidates the services tag and every page", async () => {
    signIn(ownerId, "owner@example.com");
    const [row] = await db.select().from(services).where(eq(services.slug, base.slug));
    const res = await saveService(IDLE, form({ ...base, id: row.id, intent: "publish", lead: "We animate brands." }));
    expect(res.status).toBe("ok");
    const [after] = await db.select().from(services).where(eq(services.id, row.id));
    expect(after.status).toBe("published");
    expect(after.publishedAt).toBeInstanceOf(Date);
    expect(state.tags).toContain("content:services");
    expect(state.paths).toContain("/");
    const audits = await db.select().from(auditLog).where(eq(auditLog.entityId, row.id));
    expect(audits.map((a) => a.action)).toContain("service.publish");
    const pub = audits.find((a) => a.action === "service.publish");
    expect(pub?.diff).toMatchObject({ lead: { from: "We animate.", to: "We animate brands." } });
  });

  it("refuses a slug another service uses, with a field error", async () => {
    signIn(ownerId, "owner@example.com");
    const res = await saveService(IDLE, form({ ...base, name: "Other" }));
    expect(res).toMatchObject({ status: "error", fieldErrors: { slug: expect.stringContaining("already used") } });
  });

  it("validates input with field errors and writes nothing", async () => {
    signIn(ownerId, "owner@example.com");
    const before = await db.select().from(auditLog);
    const res = await saveService(IDLE, form({ name: "", slug: "x", pastel: "9" }));
    expect(res).toMatchObject({ status: "error", fieldErrors: { name: expect.any(String), pastel: expect.any(String) } });
    expect(await db.select().from(auditLog)).toHaveLength(before.length);
  });

  it("archives instead of deleting", async () => {
    signIn(ownerId, "owner@example.com");
    const [row] = await db.select().from(services).where(eq(services.slug, base.slug));
    await saveService(IDLE, form({ ...base, id: row.id, intent: "archive" }));
    const [after] = await db.select().from(services).where(eq(services.id, row.id));
    expect(after.status).toBe("archived");
  });
});

describe("moveService", () => {
  it("swaps the order and audits it", async () => {
    signIn(ownerId, "owner@example.com");
    await saveService(IDLE, form({ ...base, name: "Second", slug: "second" }));
    const ordered = async () => (await db.select().from(services).orderBy(services.sortOrder)).map((s) => s.slug);
    expect(await ordered()).toEqual(["motion-design", "second"]);
    const [second] = await db.select().from(services).where(eq(services.slug, "second"));
    await moveService(second.id, "up");
    expect(await ordered()).toEqual(["second", "motion-design"]);
    const audits = await db.select().from(auditLog).where(eq(auditLog.action, "service.reorder"));
    expect(audits).toHaveLength(1);
  });
});

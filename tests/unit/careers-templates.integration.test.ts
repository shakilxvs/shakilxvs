import { asc, eq } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createPgliteDb, type Db } from "@/lib/db/client";
import { migratePglite } from "@/lib/db/migrate";
import { formFields, forms, jobs, roles, users } from "@/lib/db/schema";

// Form templates and new-role saves against real Postgres (PGlite) and the real requireAdmin;
// only the session and Next's request/cache APIs are stubbed (as in site-editor.integration.test.ts).
const state = vi.hoisted(() => {
  process.env.ADMIN_EMAILS = "owner@example.com";
  return { session: null as null | { user: { id: string; email: string; twoFactorEnabled: boolean }; session: { createdAt: Date } } };
});
vi.mock("next/headers", () => ({ headers: async () => new Headers({ "user-agent": "vitest" }) }));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`REDIRECT ${url}`);
  },
  notFound: () => {
    throw new Error("NOT_FOUND");
  },
}));
vi.mock("next/cache", () => ({
  updateTag: () => undefined,
  revalidateTag: () => undefined,
  revalidatePath: () => undefined,
  unstable_cache: (fn: () => unknown) => fn,
}));
vi.mock("@/lib/auth", () => ({ getAuth: () => ({ api: { getSession: async () => state.session } }) }));

const { setDb } = await import("@/lib/db");
const formActions = await import("@/modules/recruitment/forms-actions");
const { saveJob } = await import("@/modules/recruitment/admin-actions");
const { adminCopySources, copySourceOptions } = await import("@/modules/recruitment/applications-admin");

let db: Db;
let ownerId: string;

beforeAll(async () => {
  const pg = createPgliteDb();
  await migratePglite(pg.client);
  db = pg.db;
  setDb(db);
  const [owner] = await db.insert(users).values({ name: "Owner", email: "owner@example.com", twoFactorEnabled: true }).returning();
  ownerId = owner.id;
  await db.insert(roles).values({ userId: ownerId, role: "admin" });
});

beforeEach(() => {
  state.session = { user: { id: ownerId, email: "owner@example.com", twoFactorEnabled: true }, session: { createdAt: new Date() } };
});

const QUESTIONS = [
  { type: "select", label: "Which platform do you know best?", options: ["Instagram", "TikTok", "LinkedIn"], config: { look: "list" }, required: true },
  { type: "multiselect", label: "Which tools do you use?", options: ["Canva", "CapCut", "Meta Business Suite"], config: { look: "list" } },
  { type: "money", label: "Expected monthly pay", config: { currencies: ["BDT"], periods: ["month"] } },
];

/** The role editor's post: every field it renders, as a browser sends them. */
function rolePost(title: string, extra: Record<string, string> = {}) {
  const fd = new FormData();
  const base = { id: "", intent: "save", title, slug: "", department: "marketing", location: "Dhaka", remote: "hybrid", employmentType: "FULL_TIME", summary: "", description: "", pay: "", postedOn: "", validThrough: "" };
  for (const [k, v] of Object.entries({ ...base, ...extra })) fd.set(k, v);
  return fd;
}

const questionsOf = async (formId: string) => db.select().from(formFields).where(eq(formFields.formId, formId)).orderBy(asc(formFields.sortOrder));

describe("form templates", () => {
  let templateId: string;

  it("saves the questions on screen as a published template, offered under Start from", async () => {
    const res = await formActions.saveFormTemplate({ name: "Marketing roles", fields: QUESTIONS });
    expect(res.status).toBe("ok");
    templateId = (res as { id: string }).id;
    const [row] = await db.select().from(forms).where(eq(forms.id, templateId));
    expect(row).toMatchObject({ name: "Marketing roles", template: true, status: "active" });
    expect((await questionsOf(templateId)).map((q) => q.type)).toEqual(["select", "multiselect", "money"]);
    const offered = copySourceOptions(await adminCopySources(db));
    expect(offered.find((o) => o.id === templateId)).toMatchObject({ kind: "template", label: "Marketing roles" });
  });

  it("refuses a template without a name or questions", async () => {
    expect((await formActions.saveFormTemplate({ name: "", fields: QUESTIONS })).status).toBe("error");
    expect((await formActions.saveFormTemplate({ name: "Empty", fields: [] })).status).toBe("error");
  });

  it("unpublishes and publishes a template", async () => {
    const off = await formActions.setFormStatus(templateId, "archived");
    expect(off).toMatchObject({ status: "ok", message: expect.stringContaining("Unpublished") });
    expect(copySourceOptions(await adminCopySources(db)).some((o) => o.id === templateId)).toBe(false);
    const on = await formActions.setFormStatus(templateId, "active");
    expect(on).toMatchObject({ status: "ok", message: expect.stringContaining("Published") });
  });

  it("duplicates a template as an unpublished copy", async () => {
    const res = await formActions.duplicateForm(templateId);
    expect(res.status).toBe("ok");
    const copyId = (res as { id: string }).id;
    expect((res as { redirectTo?: string }).redirectTo).toBe(`/admin/jobs/templates/${copyId}`);
    const [row] = await db.select().from(forms).where(eq(forms.id, copyId));
    expect(row).toMatchObject({ name: "Marketing roles (copy)", template: true, status: "archived" });
    expect((await questionsOf(copyId)).map((q) => q.label)).toEqual((await questionsOf(templateId)).map((q) => q.label));
  });

  it("never edits a template from a role: the role gets its own form", async () => {
    const made = await saveJob({ status: "idle" }, rolePost("Content Writer"));
    expect(made.status).toBe("ok");
    const jobId = (made as { id: string }).id;
    await db.update(jobs).set({ formId: templateId }).where(eq(jobs.id, jobId));
    const res = await formActions.saveRoleForm(jobId, { fields: [{ type: "text", label: "Portfolio link" }] });
    expect(res.status).toBe("ok");
    const [job] = await db.select().from(jobs).where(eq(jobs.id, jobId));
    expect(job.formId).not.toBe(templateId);
    expect((await questionsOf(templateId)).length).toBe(3);
  });
});

describe("a new role's first save", () => {
  const roleData = rolePost;

  it("saves the questions built before saving as the role's own form", async () => {
    const res = await saveJob({ status: "idle" }, roleData("Social Media Associate", { startFields: JSON.stringify(QUESTIONS) }));
    expect(res.status).toBe("ok");
    const [job] = await db.select().from(jobs).where(eq(jobs.id, (res as { id: string }).id));
    expect(job.status).toBe("draft");
    const qs = await questionsOf(job.formId!);
    expect(qs.map((q) => q.label)).toEqual(QUESTIONS.map((q) => q.label));
    expect(qs[0].config).toEqual({ look: "list" });
  });

  it("starts with the Standard questions when none are sent", async () => {
    const res = await saveJob({ status: "idle" }, roleData("Video Editor"));
    const [job] = await db.select().from(jobs).where(eq(jobs.id, (res as { id: string }).id));
    expect((await questionsOf(job.formId!)).length).toBeGreaterThan(3);
  });

  it("refuses questions that need a look, and creates nothing", async () => {
    const before = (await db.select().from(jobs)).length;
    const res = await saveJob({ status: "idle" }, roleData("Broken Role", { startFields: JSON.stringify([{ type: "select", label: "Pick", options: ["Only one"] }]) }));
    expect(res.status).toBe("error");
    expect((res as { fieldErrors?: Record<string, string> }).fieldErrors?.startFields).toContain("two choices");
    expect((await db.select().from(jobs)).length).toBe(before);
    const garbled = await saveJob({ status: "idle" }, roleData("Broken Role", { startFields: "{not json" }));
    expect(garbled.status).toBe("error");
  });
});

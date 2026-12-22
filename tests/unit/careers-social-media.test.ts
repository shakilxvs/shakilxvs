import { asc, eq } from "drizzle-orm";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { createPgliteDb, type Db } from "@/lib/db/client";
import { migratePglite } from "@/lib/db/migrate";
import { formFields, forms, jobs } from "@/lib/db/schema";
import { applicationsCsv, csvCell, type ExportRow } from "@/modules/recruitment/applications-csv";
import { applicationFieldErrors, applicationInput, buildApplicationSchema, fieldName, snapshotAnswers } from "@/modules/recruitment/form-schema";
import { STRING_DEFS, t } from "@/modules/site/strings";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ updateTag: () => undefined, revalidateTag: () => undefined, revalidatePath: () => undefined, unstable_cache: (fn: () => unknown) => fn }));

const { dbApplyTarget } = await import("@/modules/recruitment/forms");
const { dbListJobs } = await import("@/modules/recruitment/repo");

const SLUG = "social-media-marketing";

/** A complete, valid answer set for the role's questions (CV left out: no upload keys here). */
function filled(over: Record<string, string | string[] | null> = {}) {
  const base: Record<string, string | string[]> = {
    name: "Nusrat Jahan",
    email: "nusrat@example.com",
    consent: "on",
    [fieldName("phone")]: "+880 1712 345678",
    [fieldName("gender")]: "Female",
    [fieldName("location")]: "Dhaka, Bangladesh",
    [fieldName("english-level")]: "Fluent",
    [fieldName("devices")]: ["Laptop", "Tablet"],
    [fieldName("weekly-hours")]: "5",
    [fieldName("start-date")]: "2027-01-15",
    [fieldName("expected-salary")]: "15,000 BDT",
    [fieldName("social-profile")]: "https://instagram.com/nusrat",
    [fieldName("why-you")]: "I run two small brand pages and edit Reels every week.",
    [fieldName("cv")]: "[]",
  };
  const f = new FormData();
  for (const [k, v] of Object.entries({ ...base, ...over })) {
    if (v === null) continue;
    for (const one of Array.isArray(v) ? v : [v]) f.append(k, one);
  }
  return f;
}

describe("migration 0015: the Social Media & Marketing role", () => {
  let db: Db;
  beforeAll(async () => {
    const made = createPgliteDb();
    db = made.db;
    await migratePglite(made.client);
  });

  it("publishes a real (non-sample) remote, part-time role with negotiable pay and every section", async () => {
    const [job] = await db.select().from(jobs).where(eq(jobs.slug, SLUG));
    expect(job).toMatchObject({
      title: "Social Media & Marketing Associate",
      status: "published",
      sample: false,
      remote: "remote",
      location: "Remote",
      employmentType: "PART_TIME",
      pay: "Negotiable",
      department: "growth",
    });
    expect(job.summary).toMatch(/4 to 5 hours a week/);
    expect(job.responsibilities).toHaveLength(3);
    expect(job.offer.length).toBeGreaterThan(0);
    expect(job.requirements).toContain("Female candidates only.");
    expect(job.requirements.join(" ")).toMatch(/English/);
    const listed = await dbListJobs(db);
    expect(listed.find((j) => j.slug === SLUG)?.offer).toEqual(job.offer);
  });

  it("attaches an active form with the owner's questions, in order", async () => {
    const [job] = await db.select().from(jobs).where(eq(jobs.slug, SLUG));
    const [form] = await db.select().from(forms).where(eq(forms.id, job.formId!));
    expect(form.status).toBe("active");
    const rows = await db.select().from(formFields).where(eq(formFields.formId, form.id)).orderBy(asc(formFields.sortOrder));
    const byKey = Object.fromEntries(rows.map((r) => [r.key, r]));
    expect(rows.map((r) => r.key)).toEqual([
      "phone",
      "gender",
      "location",
      "english-level",
      "devices",
      "weekly-hours",
      "start-date",
      "expected-salary",
      "social-profile",
      "social-profile-2",
      "portfolio",
      "why-you",
      "cv",
      "referrer-name",
      "referrer-phone",
    ]);
    expect(byKey.devices).toMatchObject({ type: "multiselect", options: ["Laptop", "Desktop", "Tablet"], required: true });
    expect(byKey.gender).toMatchObject({ type: "select", required: true });
    expect(byKey["start-date"].type).toBe("date");
    expect(byKey["weekly-hours"]).toMatchObject({ type: "number", config: { min: 1, max: 60 } });
    expect(byKey.cv).toMatchObject({ type: "file", required: true, config: { accept: "documents", maxMb: 10 } });
    for (const k of ["portfolio", "referrer-name", "referrer-phone", "social-profile-2"]) expect(byKey[k].required).toBe(false);
  });

  it("is idempotent: running the whole migration again changes nothing", async () => {
    const { readFileSync, readdirSync } = await import("node:fs");
    const file = readdirSync("drizzle").find((f) => f.startsWith("0015_"))!;
    const statements = readFileSync(`drizzle/${file}`, "utf8")
      .split("--> statement-breakpoint")
      .filter((st) => /ALTER TABLE|INSERT INTO/.test(st));
    expect(statements).toHaveLength(4);
    const before = await db.select({ id: formFields.id }).from(formFields);
    await db.update(jobs).set({ title: "Edited by the owner" }).where(eq(jobs.slug, SLUG));
    const { sql } = await import("drizzle-orm");
    for (const st of statements) await db.execute(sql.raw(st));
    expect(await db.select({ id: formFields.id }).from(formFields)).toHaveLength(before.length);
    const [job] = await db.select().from(jobs).where(eq(jobs.slug, SLUG));
    expect(job.title).toBe("Edited by the owner");
    await db.update(jobs).set({ title: "Social Media & Marketing Associate" }).where(eq(jobs.slug, SLUG));
  });

  it("validates an application against the role's questions on the server", async () => {
    const target = (await dbApplyTarget(db, SLUG))!;
    expect(target.fields).toHaveLength(15);
    const schema = buildApplicationSchema(target.fields, { uploads: false });

    const good = schema.safeParse(applicationInput(target.fields, filled()));
    expect(good.success).toBe(true);
    const snap = snapshotAnswers(target.fields, good.data!.answers);
    expect(snap.find((a) => a.key === "devices")?.value).toEqual(["Laptop", "Tablet"]);
    expect(snap.find((a) => a.key === "weekly-hours")?.value).toBe(5);
    expect(snap.find((a) => a.key === "referrer-name")?.value).toBeNull();

    const bad = schema.safeParse(
      applicationInput(
        target.fields,
        filled({ [fieldName("gender")]: "Robot", [fieldName("devices")]: null, [fieldName("start-date")]: "soon", [fieldName("referrer-phone")]: "call me" }),
      ),
    );
    expect(bad.success).toBe(false);
    const errors = applicationFieldErrors(bad.error!);
    expect(Object.keys(errors).sort()).toEqual([fieldName("devices"), fieldName("gender"), fieldName("referrer-phone"), fieldName("start-date")].sort());
  });

  it("with upload keys, the CV is required", async () => {
    const target = (await dbApplyTarget(db, SLUG))!;
    const r = buildApplicationSchema(target.fields, { uploads: true }).safeParse(applicationInput(target.fields, filled()));
    expect(r.success).toBe(false);
    expect(applicationFieldErrors(r.error!)[fieldName("cv")]).toBe("Add a file for “CV”.");
  });
});

describe("apply page wording comes from Texts", () => {
  it("has a built-in default for every key the form and server use", () => {
    for (const k of ["apply.title", "apply.submit", "apply.success.title", "apply.next.5.text", "apply.q.required", "apply.err.consent"]) {
      expect(k in STRING_DEFS).toBe(true);
    }
    expect(t({}, "apply.success.body", { role: "Designer" })).toBe("Thanks for applying for Designer. We read every application and reply either way.");
  });

  it("server-side messages use the overrides, with the question filled in", () => {
    const fields = [{ key: "gender", type: "select" as const, label: "Gender", help: "", required: true, options: ["Female", "Male"], config: {} }];
    const copy = { "apply.q.select": "Choose one for {label}, please.", "apply.err.name": "Your name, please." };
    const r = buildApplicationSchema(fields, { uploads: false, copy }).safeParse(applicationInput(fields, new FormData()));
    const errors = applicationFieldErrors(r.error!);
    expect(errors[fieldName("gender")]).toBe("Choose one for Gender, please.");
    expect(errors.name).toBe("Your name, please.");
    // No overrides: today's text.
    const plain = applicationFieldErrors(buildApplicationSchema(fields, { uploads: false }).safeParse(applicationInput(fields, new FormData())).error!);
    expect(plain[fieldName("gender")]).toBe("Pick an option for “Gender”.");
    expect(plain.email).toBe("Add a valid email so we can reply.");
  });
});

describe("applications CSV", () => {
  const row = (over: Partial<ExportRow>): ExportRow => ({
    ref: "AP-1A2B3C4D",
    createdAt: new Date("2026-12-22T10:00:00Z"),
    jobTitle: "Social Media & Marketing Associate",
    stage: "applied",
    rating: null,
    name: "Nusrat Jahan",
    email: "nusrat@example.com",
    answers: [],
    ...over,
  });

  it("adds one column per question across roles, and fills each row by key", () => {
    const csv = applicationsCsv([
      row({
        answers: [
          { key: "devices", label: "Which devices do you have?", type: "multiselect", value: ["Laptop", "Tablet"] },
          { key: "weekly-hours", label: "Hours you can give each week", type: "number", value: 5 },
          { key: "cv", label: "CV", type: "file", value: ["cv.pdf"] },
        ],
      }),
      row({ ref: "AP-22222222", name: "Rafi", jobTitle: "Motion Designer", rating: 4, answers: [{ key: "tool", label: "Main tool", type: "select", value: "Rive" }] }),
    ]);
    expect(csv.startsWith("\uFEFF")).toBe(true);
    const [head, first, second] = csv.slice(1).trim().split("\r\n");
    expect(head).toBe(
      ["Reference", "Applied", "Role", "Stage", "Rating", "Name", "Email", "Which devices do you have?", "Hours you can give each week", "CV", "Main tool"]
        .map(csvCell)
        .join(","),
    );
    expect(first).toContain('"Laptop, Tablet","5","cv.pdf",""');
    expect(second).toMatch(/"4","Rafi",.*"","","","Rive"$/);
  });

  it("never lets a spreadsheet run an answer as a formula", () => {
    expect(csvCell("=HYPERLINK(\"x\")")).toBe(`"'=HYPERLINK(""x"")"`);
    expect(csvCell("+880 1712")).toBe(`"'+880 1712"`);
    expect(csvCell("plain")).toBe('"plain"');
  });
});

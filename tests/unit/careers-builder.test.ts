import { readFileSync } from "node:fs";
import path from "node:path";
import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import { createPgliteDb, type Db } from "@/lib/db/client";
import { migratePglite } from "@/lib/db/migrate";
import { formFields, jobs } from "@/lib/db/schema";
import {
  askedFields,
  buildApplicationSchema,
  applicationInput,
  conditionMet,
  describeCondition,
  fieldName,
  fieldWidth,
  fileFormats,
  fileGroups,
  fileMaxCount,
  fileTypesLabel,
  formDefSchema,
  ratingRange,
  snapshotAnswers,
  visibleFields,
  type FormFieldDef,
} from "@/modules/recruitment/form-schema";
import { FORM_TEMPLATES } from "@/modules/recruitment/form-templates";
import { roleView, statusWords } from "@/modules/recruitment/role-status";

const q = (f: Partial<FormFieldDef> & Pick<FormFieldDef, "key" | "type" | "label">): FormFieldDef => ({ help: "", required: false, options: [], config: {}, ...f });

const FIELDS: FormFieldDef[] = [
  q({ key: "intro", type: "section", label: "About you", help: "A few quick things." }),
  q({ key: "referred", type: "yesno", label: "Did someone refer you?", required: true }),
  q({ key: "referrer", type: "text", label: "Who referred you?", required: true, config: { showIf: { field: "referred", op: "is", value: "Yes" } } }),
  q({ key: "tools", type: "multiselect", label: "Tools", options: ["Figma", "Rive", "Blender"] }),
  q({ key: "rive-years", type: "number", label: "Years with Rive", config: { showIf: { field: "tools", op: "is", value: "Rive" } } }),
  // Depends on a hidden question, so it stays hidden too.
  q({ key: "rive-link", type: "url", label: "A Rive file", config: { showIf: { field: "rive-years", op: "answered" } } }),
  q({ key: "skill", type: "rating", label: "Motion skill", required: true, config: { min: 1, max: 5 } }),
  q({ key: "level", type: "dropdown", label: "Level", required: true, options: ["Junior", "Mid", "Senior"] }),
];

function fd(entries: Record<string, string | string[]>) {
  const f = new FormData();
  f.set("name", "Test Person");
  f.set("email", "test@example.com");
  f.set("consent", "on");
  for (const [k, v] of Object.entries(entries)) for (const one of Array.isArray(v) ? v : [v]) f.append(fieldName(k), one);
  return f;
}

describe("conditions", () => {
  it("meets each operator", () => {
    expect(conditionMet({ field: "a", op: "is", value: "Yes" }, ["Yes"])).toBe(true);
    expect(conditionMet({ field: "a", op: "is", value: "Yes" }, ["No"])).toBe(false);
    expect(conditionMet({ field: "a", op: "is_not", value: "Yes" }, [])).toBe(true);
    expect(conditionMet({ field: "a", op: "answered" }, ["x"])).toBe(true);
    expect(conditionMet({ field: "a", op: "empty" }, ["x"])).toBe(false);
  });

  it("shows follow-up questions only when the earlier answer matches, chaining through hidden ones", () => {
    const keys = (answers: Record<string, string[]>) => visibleFields(FIELDS, (k) => answers[k] ?? []).map((f) => f.key);
    expect(keys({})).toEqual(["intro", "referred", "tools", "skill", "level"]);
    expect(keys({ referred: ["Yes"] })).toContain("referrer");
    expect(keys({ tools: ["Figma", "Rive"] })).toContain("rive-years");
    expect(keys({ tools: ["Figma"], "rive-years": ["3"] })).not.toContain("rive-link");
    expect(keys({ tools: ["Rive"], "rive-years": ["3"] })).toContain("rive-link");
  });

  it("checks and stores only what the applicant was asked (no headings, no hidden answers)", () => {
    const sent = fd({ referred: "No", referrer: "Someone sneaky", skill: "4", level: "Mid" });
    const asked = askedFields(FIELDS, sent);
    expect(asked.map((f) => f.key)).toEqual(["referred", "tools", "skill", "level"]);
    const parsed = buildApplicationSchema(asked, { uploads: false }).safeParse(applicationInput(asked, sent));
    expect(parsed.success).toBe(true);
    const snap = snapshotAnswers(asked, parsed.data!.answers as Record<string, unknown>);
    expect(snap.map((a) => a.key)).not.toContain("referrer");
    expect(JSON.stringify(snap)).not.toContain("Someone sneaky");
  });

  it("requires a shown follow-up", () => {
    const sent = fd({ referred: "Yes", skill: "3", level: "Junior" });
    const asked = askedFields(FIELDS, sent);
    const parsed = buildApplicationSchema(asked, { uploads: false }).safeParse(applicationInput(asked, sent));
    expect(parsed.success).toBe(false);
  });

  it("describes a condition in words", () => {
    expect(describeCondition({ field: "referred", op: "is", value: "Yes" }, { label: "Did someone refer you?", type: "yesno" })).toBe("“Did someone refer you?” is Yes");
    expect(describeCondition({ field: "tools", op: "is", value: "Rive" }, { label: "Tools", type: "multiselect" })).toBe("“Tools” includes Rive");
    expect(describeCondition({ field: "ok", op: "answered" }, { label: "Weekends", type: "consent" })).toBe("“Weekends” is ticked");
  });
});

describe("new answer types", () => {
  const schema = (f: FormFieldDef) => buildApplicationSchema([f], { uploads: false });
  const input = (f: FormFieldDef, v: Record<string, string>) => applicationInput([f], fd(v));

  it("rating stays inside its scale", () => {
    const f = FIELDS.find((x) => x.key === "skill")!;
    expect(schema(f).safeParse(input(f, { skill: "5" })).success).toBe(true);
    expect(schema(f).safeParse(input(f, { skill: "6" })).success).toBe(false);
    expect(schema(f).safeParse(input(f, { skill: "0" })).success).toBe(false);
    expect(ratingRange({})).toEqual({ min: 1, max: 5 });
    expect(ratingRange({ min: 0, max: 10 })).toEqual({ min: 0, max: 10 });
  });

  it("yes or no and dropdown accept only their own options", () => {
    const yn = FIELDS.find((x) => x.key === "referred")!;
    expect(schema(yn).safeParse(input(yn, { referred: "Yes" })).success).toBe(true);
    expect(schema(yn).safeParse(input(yn, { referred: "Maybe" })).success).toBe(false);
    const dd = FIELDS.find((x) => x.key === "level")!;
    expect(schema(dd).safeParse(input(dd, { level: "Senior" })).success).toBe(true);
    expect(schema(dd).safeParse(input(dd, { level: "Lead" })).success).toBe(false);
  });

  it("file questions take their types, size and count from the builder", () => {
    expect(fileGroups({})).toEqual(["pdf", "word"]);
    expect(fileFormats({ types: ["images"] })).toEqual(expect.arrayContaining(["jpg", "png", "webp"]));
    expect(fileFormats({ types: ["images"] })).not.toContain("pdf");
    expect(fileTypesLabel({ types: ["pdf", "word"] })).toBe("PDF or Word");
    expect(fileMaxCount({ maxFiles: 5 })).toBe(5);
    expect(fileMaxCount({ maxFiles: 99 })).toBe(10);
    // The old documents/images setting still reads the same.
    expect(fileFormats({ accept: "images" })).toEqual(fileFormats({ types: ["images"] }));
  });

  it("text fields default to half a row, long answers and files to a full row", () => {
    expect(fieldWidth({ type: "text" })).toBe("half");
    expect(fieldWidth({ type: "text", config: { width: "full" } })).toBe("full");
    expect(fieldWidth({ type: "textarea", config: { width: "half" } })).toBe("full");
    expect(fieldWidth({ type: "file" })).toBe("full");
  });
});

describe("saving a form from the builder", () => {
  const base = { name: "Motion" };

  it("keeps a valid condition and follows a renamed key", () => {
    const parsed = formDefSchema.safeParse({
      ...base,
      fields: [
        { key: "", type: "yesno", label: "Referred?" },
        { key: "", type: "text", label: "By whom?", config: { showIf: { field: "referred", op: "is", value: "Yes" } } },
      ],
    });
    expect(parsed.success).toBe(true);
    expect(parsed.data!.fields[1].config.showIf).toEqual({ field: "referred", op: "is", value: "Yes" });
  });

  it("refuses a condition on a later question, an unsuitable question or an unknown answer", () => {
    const later = formDefSchema.safeParse({
      ...base,
      fields: [
        { key: "a", type: "text", label: "A", config: { showIf: { field: "b", op: "answered" } } },
        { key: "b", type: "yesno", label: "B" },
      ],
    });
    expect(later.success).toBe(false);
    const unsuitable = formDefSchema.safeParse({
      ...base,
      fields: [
        { key: "a", type: "text", label: "A" },
        { key: "b", type: "text", label: "B", config: { showIf: { field: "a", op: "answered" } } },
      ],
    });
    expect(unsuitable.success).toBe(false);
    const unknown = formDefSchema.safeParse({
      ...base,
      fields: [
        { key: "a", type: "select", label: "A", options: ["X", "Y"] },
        { key: "b", type: "text", label: "B", config: { showIf: { field: "a", op: "is", value: "Z" } } },
      ],
    });
    expect(unknown.success).toBe(false);
  });

  it("checks rating scales and never requires a heading", () => {
    expect(formDefSchema.safeParse({ ...base, fields: [{ type: "rating", label: "R", config: { min: 1, max: 12 } }] }).success).toBe(false);
    const ok = formDefSchema.safeParse({ ...base, fields: [{ type: "section", label: "Part two", required: true }] });
    expect(ok.success && ok.data.fields[0].required).toBe(false);
  });

  it("every template is a valid form", () => {
    for (const t of FORM_TEMPLATES) {
      const parsed = formDefSchema.safeParse({ name: t.name, fields: t.fields });
      expect(parsed.success, `${t.name}: ${parsed.success ? "" : parsed.error.message}`).toBe(true);
    }
    expect(FORM_TEMPLATES.map((t) => t.name)).toEqual(expect.arrayContaining(["Standard", "Creative role"]));
  });
});

describe("role status in the console", () => {
  it("says honestly whether an open role is on the live site", () => {
    expect(roleView({ status: "published", sample: false }, false)).toBe("live");
    expect(roleView({ status: "published", sample: true }, false)).toBe("sample-hidden");
    expect(roleView({ status: "published", sample: true }, true)).toBe("live");
    expect(roleView({ status: "draft", sample: false }, true)).toBe("draft");
    expect(roleView({ status: "filled", sample: false }, true)).toBe("closed");
    expect(statusWords("under_review")).toBe("Under review");
  });
});

describe("migration 0017", () => {
  let db: Db;
  let client: ReturnType<typeof createPgliteDb>["client"];
  beforeAll(async () => {
    const made = createPgliteDb();
    db = made.db;
    client = made.client;
    await migratePglite(client);
  });

  it("adds the new field types and the role description, and can run twice", async () => {
    const sql = readFileSync(path.join(process.cwd(), "drizzle", "0017_careers_builder.sql"), "utf8");
    for (const stmt of sql.split("--> statement-breakpoint")) if (stmt.trim()) await client.exec(stmt);
    const types = await client.query<{ v: string }>("select unnest(enum_range(null::form_field_type))::text as v");
    expect(types.rows.map((r) => r.v)).toEqual(expect.arrayContaining(["dropdown", "yesno", "rating", "section"]));
    const [job] = await db.select().from(jobs).limit(1);
    expect(job.description).toBe("");
  });

  it("stops the CV help from repeating the file types", async () => {
    const cv = await db.select().from(formFields).where(eq(formFields.key, "cv"));
    for (const row of cv) expect(row.help).not.toMatch(/PDF or Word, up to 10 MB/);
  });
});

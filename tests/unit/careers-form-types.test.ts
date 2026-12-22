import { readFileSync } from "node:fs";
import path from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { cardTitle, kindOf, starter, KINDS } from "@/components/admin/form-builder/field-types";
import { createPgliteDb } from "@/lib/db/client";
import { migratePglite } from "@/lib/db/migrate";
import { forms } from "@/lib/db/schema";
import { answerText } from "@/modules/recruitment/applications-csv";
import {
  applicationInput,
  askedFields,
  buildApplicationSchema,
  choiceLook,
  dateLimit,
  fieldName,
  fieldWidth,
  formDefSchema,
  snapshotAnswers,
  type FormFieldDef,
} from "@/modules/recruitment/form-schema";

const q = (f: Partial<FormFieldDef> & Pick<FormFieldDef, "key" | "type" | "label">): FormFieldDef => ({ help: "", required: false, options: [], config: {}, ...f });

/** A submission with the fixed fields, then raw form entries (names as the browser posts them). */
function post(entries: Record<string, string | string[]>) {
  const f = new FormData();
  f.set("name", "Test Person");
  f.set("email", "test@example.com");
  f.set("consent", "on");
  for (const [k, v] of Object.entries(entries)) for (const one of Array.isArray(v) ? v : [v]) f.append(k, one);
  return f;
}
const check = (f: FormFieldDef, entries: Record<string, string | string[]>) => buildApplicationSchema([f], { uploads: false }).safeParse(applicationInput([f], post(entries)));
const firstError = (r: ReturnType<typeof check>) => (r.success ? "" : (r.error.issues[0]?.message ?? ""));
const n = (key: string) => fieldName(key);

describe("address questions", () => {
  const home = q({ key: "home", type: "address", label: "Where do you live?", required: true });

  it("needs the street, city and country when required, and names what is missing", () => {
    const r = check(home, { [`${n("home")}.city`]: "Dhaka" });
    expect(r.success).toBe(false);
    expect(firstError(r)).toContain("street");
    expect(firstError(r)).toContain("country");
    const ok = check(home, { [`${n("home")}.street`]: "12 Road 5", [`${n("home")}.city`]: "Dhaka", [`${n("home")}.country`]: "Bangladesh" });
    expect(ok.success).toBe(true);
    expect(ok.data!.answers[n("home")]).toEqual({ street: "12 Road 5", city: "Dhaka", country: "Bangladesh" });
  });

  it("asks only the city and country when set to that", () => {
    const city = q({ key: "home", type: "address", label: "City", required: true, config: { parts: "city" } });
    const ok = check(city, { [`${n("home")}.city`]: "Sylhet", [`${n("home")}.country`]: "Bangladesh", [`${n("home")}.street`]: "ignored" });
    expect(ok.success).toBe(true);
    expect(ok.data!.answers[n("home")]).toEqual({ city: "Sylhet", country: "Bangladesh" });
  });

  it("may be left blank when optional, but once started needs a city and country", () => {
    const opt = { ...home, required: false };
    const blank = check(opt, {});
    expect(blank.success).toBe(true);
    expect(blank.data!.answers[n("home")]).toBeNull();
    expect(check(opt, { [`${n("home")}.postcode`]: "1207" }).success).toBe(false);
    expect(check(opt, { [`${n("home")}.city`]: "Dhaka", [`${n("home")}.country`]: "Bangladesh" }).success).toBe(true);
  });

  it("reads as one line in admin and the CSV", () => {
    const parsed = check(home, { [`${n("home")}.street`]: "12 Road 5", [`${n("home")}.city`]: "Dhaka", [`${n("home")}.postcode`]: "1207", [`${n("home")}.country`]: "Bangladesh" });
    const [snap] = snapshotAnswers([home], parsed.data!.answers);
    expect(answerText(snap)).toBe("12 Road 5, Dhaka, 1207, Bangladesh");
  });
});

describe("money questions", () => {
  const pay = q({ key: "pay", type: "money", label: "Expected pay", required: true, config: { currencies: ["BDT", "USD"], periods: ["month", "year"], min: 0, max: 500000 } });

  it("takes an amount with commas, a listed currency and how often", () => {
    const r = check(pay, { [`${n("pay")}.amount`]: "45,000", [`${n("pay")}.currency`]: "BDT", [`${n("pay")}.period`]: "month" });
    expect(r.success).toBe(true);
    const [snap] = snapshotAnswers([pay], r.data!.answers);
    expect(snap.value).toEqual({ amount: 45000, currency: "BDT", period: "month" });
    expect(answerText(snap)).toBe("45,000 BDT per month");
  });

  it("refuses words, amounts out of range and currencies not offered", () => {
    expect(firstError(check(pay, { [`${n("pay")}.amount`]: "lots", [`${n("pay")}.currency`]: "BDT", [`${n("pay")}.period`]: "month" }))).toContain("15000");
    expect(check(pay, { [`${n("pay")}.amount`]: "900000", [`${n("pay")}.currency`]: "BDT", [`${n("pay")}.period`]: "month" }).success).toBe(false);
    expect(check(pay, { [`${n("pay")}.amount`]: "100", [`${n("pay")}.currency`]: "EUR", [`${n("pay")}.period`]: "month" }).success).toBe(false);
    expect(check(pay, { [`${n("pay")}.amount`]: "100", [`${n("pay")}.currency`]: "BDT", [`${n("pay")}.period`]: "hour" }).success).toBe(false);
  });

  it("is required unless optional, and fills one currency or period without asking", () => {
    expect(check(pay, {}).success).toBe(false);
    const single = q({ key: "rate", type: "money", label: "Rate", config: { currencies: ["USD"], periods: ["hour"] } });
    expect(check(single, {}).data!.answers[n("rate")]).toBeNull();
    expect(check(single, { [`${n("rate")}.amount`]: "25" }).data!.answers[n("rate")]).toEqual({ amount: 25, currency: "USD", period: "hour" });
  });
});

describe("rules on text, choices and dates", () => {
  it("text has a shortest answer", () => {
    const why = q({ key: "why", type: "textarea", label: "Why us?", required: true, config: { minLength: 20 } });
    expect(firstError(check(why, { [n("why")]: "Because." }))).toContain("at least 20");
    expect(check(why, { [n("why")]: "Because I like the work you ship." }).success).toBe(true);
  });

  it("several choices can need a fewest number, but may still be skipped when optional", () => {
    const tools = q({ key: "tools", type: "multiselect", label: "Tools", options: ["A", "B", "C", "D"], config: { minChoices: 2, maxChoices: 3 } });
    expect(firstError(check(tools, { [n("tools")]: ["A"] }))).toContain("at least 2");
    expect(check(tools, { [n("tools")]: ["A", "C"] }).success).toBe(true);
    expect(check(tools, { [n("tools")]: ["A", "B", "C", "D"] }).success).toBe(false);
    expect(check(tools, {}).success).toBe(true);
  });

  it("dates stay inside the range, with a day of slack around today", () => {
    const start = q({ key: "start", type: "date", label: "Start date", config: { minDate: "2027-01-01", maxDate: "2027-06-30" } });
    expect(check(start, { [n("start")]: "2026-12-31" }).success).toBe(false);
    expect(check(start, { [n("start")]: "2027-03-01" }).success).toBe(true);
    expect(check(start, { [n("start")]: "2027-07-01" }).success).toBe(false);
    const future = q({ key: "start", type: "date", label: "Start date", config: { minDate: "today" } });
    const today = new Date().toISOString().slice(0, 10);
    const yesterday = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
    const longAgo = new Date(Date.now() - 5 * 86400000).toISOString().slice(0, 10);
    expect(check(future, { [n("start")]: today }).success).toBe(true);
    expect(check(future, { [n("start")]: yesterday }).success).toBe(true);
    expect(check(future, { [n("start")]: longAgo }).success).toBe(false);
    expect(dateLimit("today", new Date("2027-02-03T10:00:00Z"))).toBe("2027-02-03");
    expect(dateLimit("not a date")).toBeUndefined();
  });
});

describe("text blocks and looks", () => {
  it("a text block shows text and takes no answer", () => {
    const fields = [q({ key: "note", type: "note", label: "Text block", help: "Answer in English or Bangla." }), q({ key: "city", type: "text", label: "City" })];
    expect(askedFields(fields, post({})).map((f) => f.key)).toEqual(["city"]);
    expect(fieldWidth(fields[0])).toBe("full");
  });

  it("choice questions look like a list, buttons or a dropdown", () => {
    expect(choiceLook({ type: "select" })).toBe("buttons");
    expect(choiceLook({ type: "select", config: { look: "list" } })).toBe("list");
    expect(choiceLook({ type: "select", config: { look: "dropdown" } })).toBe("buttons");
    expect(choiceLook({ type: "multiselect", config: { look: "dropdown" } })).toBe("dropdown");
    expect(choiceLook({ type: "dropdown" })).toBe("dropdown");
    // A list takes the whole row unless set to half.
    expect(fieldWidth({ type: "select", config: { look: "list" } })).toBe("full");
    expect(fieldWidth({ type: "select", config: { look: "list", width: "half" } })).toBe("half");
  });
});

describe("saving the new kinds from the builder", () => {
  const save = (fields: unknown[]) => formDefSchema.safeParse({ name: "Social media", fields });

  it("every kind in the palette starts as a valid question once labelled", () => {
    for (const k of KINDS) {
      const s = starter(k.id);
      const parsed = save([{ ...s, label: s.label || k.label, help: k.type === "note" ? "Some text." : "" }]);
      expect(parsed.success, `${k.label}: ${parsed.success ? "" : parsed.error.message}`).toBe(true);
      expect(kindOf(parsed.data!.fields[0]).id, k.label).toBe(k.id);
    }
  });

  it("a text block needs its text, not a label, and never is required", () => {
    expect(save([{ type: "note", label: "", help: "" }]).success).toBe(false);
    const ok = save([{ type: "note", label: "", help: "Read this first.", required: true }]);
    expect(ok.success).toBe(true);
    expect(ok.data!.fields[0]).toMatchObject({ label: "Text block", required: false });
    expect(cardTitle(ok.data!.fields[0])).toBe("Read this first.");
  });

  it("refuses rules that cannot be met", () => {
    expect(save([{ type: "text", label: "A", config: { minLength: 50, maxLength: 10 } }]).success).toBe(false);
    expect(save([{ type: "multiselect", label: "A", options: ["X", "Y"], config: { minChoices: 3 } }]).success).toBe(false);
    expect(save([{ type: "date", label: "A", config: { minDate: "2027-05-01", maxDate: "2027-01-01" } }]).success).toBe(false);
    expect(save([{ type: "money", label: "A", config: { min: 10, max: 1 } }]).success).toBe(false);
    expect(save([{ type: "money", label: "A", config: { currencies: ["XYZ"] } }]).success).toBe(false);
    expect(save([{ type: "money", label: "A", config: { periods: ["fortnight"] } }]).success).toBe(false);
  });

  it("drops settings that do not belong to the type", () => {
    const parsed = save([
      { type: "select", label: "A", options: ["X", "Y"], config: { look: "dropdown", minLength: 3 } },
      { type: "address", label: "B", config: { parts: "city", currencies: ["USD"] } },
    ]);
    expect(parsed.success).toBe(true);
    expect(parsed.data!.fields[0].config).toEqual({});
    expect(parsed.data!.fields[1].config).toEqual({ parts: "city" });
  });
});

describe("migration 0028", () => {
  const made = createPgliteDb();
  beforeAll(async () => {
    await migratePglite(made.client);
  });

  it("adds address, money and text block, and the template flag, and can run twice", async () => {
    const sql = readFileSync(path.join(process.cwd(), "drizzle", "0028_form_kinds.sql"), "utf8");
    for (const stmt of sql.split("--> statement-breakpoint")) if (stmt.trim()) await made.client.exec(stmt);
    const types = await made.client.query<{ v: string }>("select unnest(enum_range(null::form_field_type))::text as v");
    expect(types.rows.map((r) => r.v)).toEqual(expect.arrayContaining(["address", "money", "note"]));
    const rows = await made.db.select().from(forms);
    expect(rows.length).toBeGreaterThan(0);
    for (const f of rows) expect(f.template).toBe(false);
  });
});

import { describe, expect, it } from "vitest";
import { BRIEF_STEPS, BUDGETS, EMPTY_BRIEF, PROJECT_TYPES, SCOPES, TIMELINES, validateBriefStep, type BriefValues } from "@/modules/inquiries";
import { briefFromFormData, briefSchema } from "@/modules/inquiries/schema";

const VALID: BriefValues = {
  type: PROJECT_TYPES[0].value,
  scope: [SCOPES[1], SCOPES[2]],
  budget: BUDGETS[1],
  timeline: TIMELINES[0].value,
  deadline: "",
  name: "Test Person",
  email: "test@example.com",
  company: "",
  message: "",
};

function toFormData(v: BriefValues, extra: Record<string, string> = {}) {
  const fd = new FormData();
  fd.set("type", v.type);
  for (const s of v.scope) fd.append("scope", s);
  for (const k of ["budget", "timeline", "deadline", "name", "email", "company", "message"] as const) fd.set(k, v[k]);
  for (const [k, val] of Object.entries(extra)) fd.set(k, val);
  return fd;
}

describe("validateBriefStep", () => {
  it("has five steps", () => {
    expect(BRIEF_STEPS).toEqual(["Type", "Scope", "Timeline", "Details", "Review"]);
  });

  it("rejects an empty brief on each step with its own message", () => {
    expect(validateBriefStep(1, EMPTY_BRIEF)).toBe("Pick the closest option, or Not sure yet.");
    expect(validateBriefStep(2, EMPTY_BRIEF)).toBe("Pick a budget range, or Not sure yet.");
    expect(validateBriefStep(3, EMPTY_BRIEF)).toBe("Pick when you would like to start.");
    expect(validateBriefStep(4, EMPTY_BRIEF)).toBe("Add your name and a valid email so we can reply.");
    expect(validateBriefStep(5, EMPTY_BRIEF)).toBe("");
  });

  it("accepts a complete brief on every step", () => {
    for (let n = 1; n <= 5; n++) expect(validateBriefStep(n, VALID)).toBe("");
  });

  it("rejects values outside the option lists", () => {
    expect(validateBriefStep(1, { ...VALID, type: "rocket" })).not.toBe("");
    expect(validateBriefStep(2, { ...VALID, budget: "A lot" })).not.toBe("");
    expect(validateBriefStep(3, { ...VALID, timeline: "Tomorrow" })).not.toBe("");
  });

  it("does not require a scope", () => {
    expect(validateBriefStep(2, { ...VALID, scope: [] })).toBe("");
  });

  it("checks name and email on step 4", () => {
    expect(validateBriefStep(4, { ...VALID, name: "   " })).not.toBe("");
    expect(validateBriefStep(4, { ...VALID, email: "not-an-email" })).not.toBe("");
    expect(validateBriefStep(4, { ...VALID, email: "a@b" })).not.toBe("");
    expect(validateBriefStep(4, { ...VALID, email: "  test@example.com  " })).toBe("");
  });
});

describe("briefFromFormData", () => {
  it("reads every field, repeated scope and a trimmed email", () => {
    const data = briefFromFormData(toFormData({ ...VALID, email: "  test@example.com " }, { consent: "on" }));
    expect(data.type).toBe(VALID.type);
    expect(data.scope).toEqual(VALID.scope);
    expect(data.budget).toBe(VALID.budget);
    expect(data.email).toBe("test@example.com");
    expect(data.consent).toBe("on");
  });

  it("returns empty values for missing fields", () => {
    const data = briefFromFormData(new FormData());
    expect(data.scope).toEqual([]);
    expect(data.type).toBe("");
    expect(data.email).toBe("");
    expect(data.consent).toBe("");
  });
});

describe("briefSchema", () => {
  const parse = (v: BriefValues, extra: Record<string, string> = { consent: "on" }) => briefSchema.safeParse(briefFromFormData(toFormData(v, extra)));

  it("accepts a valid brief with consent", () => {
    const r = parse(VALID);
    expect(r.success).toBe(true);
    if (r.success) {
      expect(r.data.scope).toEqual(VALID.scope);
      expect(r.data.company).toBe("");
    }
  });

  it("requires consent", () => {
    const r = parse(VALID, {});
    expect(r.success).toBe(false);
    if (!r.success) expect(r.error.issues.some((i) => i.path[0] === "consent" && i.message === "Please agree to the privacy notice.")).toBe(true);
  });

  it("rejects unknown options and scopes", () => {
    expect(parse({ ...VALID, type: "rocket" }).success).toBe(false);
    expect(parse({ ...VALID, budget: "A lot" }).success).toBe(false);
    expect(parse({ ...VALID, timeline: "Tomorrow" }).success).toBe(false);
    expect(parse({ ...VALID, scope: ["Catering"] }).success).toBe(false);
  });

  it("rejects a missing name, a bad email and an overlong message", () => {
    expect(parse({ ...VALID, name: "  " }).success).toBe(false);
    expect(parse({ ...VALID, email: "nope" }).success).toBe(false);
    expect(parse({ ...VALID, message: "x".repeat(4001) }).success).toBe(false);
  });

  it("trims text fields", () => {
    const r = parse({ ...VALID, name: "  Test Person  ", company: "  Acme  " });
    expect(r.success && r.data.name).toBe("Test Person");
    expect(r.success && r.data.company).toBe("Acme");
  });

  it("agrees with the client-side step checks on the option lists", () => {
    for (const t of PROJECT_TYPES) expect(parse({ ...VALID, type: t.value }).success).toBe(true);
    for (const b of BUDGETS) expect(parse({ ...VALID, budget: b }).success).toBe(true);
    for (const t of TIMELINES) expect(parse({ ...VALID, timeline: t.value }).success).toBe(true);
  });
});

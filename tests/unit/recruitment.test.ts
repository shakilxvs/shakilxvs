import { describe, expect, it } from "vitest";
import {
  applicationFromFormData,
  employmentLabel,
  generalApplicationSchema,
  getJob,
  listDepartments,
  listJobs,
  listJobSlugs,
  remoteLabel,
} from "@/modules/recruitment";

describe("recruitment queries", () => {
  it("has no real roles: nothing is listed when samples are hidden", async () => {
    expect(await listJobs({ includeSamples: false })).toEqual([]);
    expect(await listJobSlugs({ includeSamples: false })).toEqual([]);
    expect(await getJob("senior-full-stack-engineer", { includeSamples: false })).toBeNull();
  });

  it("lists the prototype roles as labelled samples when samples are shown", async () => {
    const jobs = await listJobs({ includeSamples: true });
    expect(jobs.length).toBe(6);
    expect(jobs.every((j) => j.sample === true)).toBe(true);
    expect(jobs.every((j) => j.pay === undefined)).toBe(true);
  });

  it("filters by department", async () => {
    const eng = await listJobs({ department: "engineering", includeSamples: true });
    expect(eng.map((j) => j.slug)).toEqual(["senior-full-stack-engineer", "mobile-engineer"]);
    expect(await listJobs({ department: "operations", includeSamples: true })).toEqual([]);
  });

  it("finds a role by slug", async () => {
    const job = await getJob("product-designer", { includeSamples: true });
    expect(job?.title).toBe("Product Designer");
    expect(await getJob("nope", { includeSamples: true })).toBeNull();
  });

  it("keeps every department, with counts from visible roles", async () => {
    const on = await listDepartments({ includeSamples: true });
    expect(on.find((d) => d.slug === "engineering")?.count).toBe(2);
    expect(on.find((d) => d.slug === "operations")?.count).toBe(0);
    const off = await listDepartments({ includeSamples: false });
    expect(off.length).toBe(on.length);
    expect(off.every((d) => d.count === 0)).toBe(true);
  });

  it("labels employment and remote types", () => {
    expect(employmentLabel("FULL_TIME")).toBe("Full-time");
    expect(employmentLabel("CONTRACTOR")).toBe("Contract");
    expect(remoteLabel("onsite")).toBe("On-site");
  });
});

function fd(values: Record<string, string>) {
  const f = new FormData();
  for (const [k, v] of Object.entries(values)) f.set(k, v);
  return f;
}

const VALID = {
  name: "  Rahim Uddin ",
  email: " rahim@example.com ",
  discipline: "design",
  cvUrl: "https://drive.example.com/cv.pdf",
  portfolioUrl: "",
  note: "",
  consent: "on",
};

describe("generalApplicationSchema", () => {
  it("accepts a complete application and trims fields", () => {
    const r = generalApplicationSchema.safeParse(applicationFromFormData(fd(VALID)));
    expect(r.success).toBe(true);
    if (r.success) {
      expect(r.data.name).toBe("Rahim Uddin");
      expect(r.data.email).toBe("rahim@example.com");
      expect(r.data.portfolioUrl).toBe("");
    }
  });

  it("accepts a missing discipline and an optional portfolio link", () => {
    const r = generalApplicationSchema.safeParse(
      applicationFromFormData(fd({ ...VALID, discipline: "", portfolioUrl: "https://github.com/someone" })),
    );
    expect(r.success).toBe(true);
  });

  it.each([
    ["name", { name: "" }],
    ["email", { email: "not-an-email" }],
    ["cvUrl", { cvUrl: "" }],
    ["cvUrl", { cvUrl: "javascript:alert(1)" }],
    ["cvUrl", { cvUrl: "ftp://example.com/cv.pdf" }],
    ["portfolioUrl", { portfolioUrl: "github.com/someone" }],
    ["discipline", { discipline: "astronaut" }],
    ["consent", { consent: "" }],
  ])("rejects a bad %s", (field, patch) => {
    const r = generalApplicationSchema.safeParse(applicationFromFormData(fd({ ...VALID, ...patch })));
    expect(r.success).toBe(false);
    if (!r.success) expect(r.error.issues.map((i) => i.path[0])).toContain(field);
  });

  it("rejects an overlong note", () => {
    const r = generalApplicationSchema.safeParse(applicationFromFormData(fd({ ...VALID, note: "x".repeat(4001) })));
    expect(r.success).toBe(false);
  });
});

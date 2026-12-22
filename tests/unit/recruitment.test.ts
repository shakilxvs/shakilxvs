import { describe, expect, it } from "vitest";
import { JOBS, seedJobStatus } from "@/modules/recruitment/content";
import { jobToRow } from "@/modules/recruitment/repo";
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
  // The seed's roles are all fictional samples, seeded as drafts (0034): with no database, nothing
  // is listed or takes applications, whatever the sample switch says.
  it("seeds every sample role as a draft, so no one applies to a role that does not exist", () => {
    expect(JOBS).toHaveLength(6);
    expect(JOBS.every((j) => j.sample === true && seedJobStatus(j) === "draft")).toBe(true);
    const row = jobToRow(JOBS[0]);
    expect(row.status).toBe("draft");
    expect(row.publishedAt).toBeNull();
    expect(seedJobStatus({ sample: false })).toBe("published");
  });

  it("lists no seed role, with sample content on or off", async () => {
    for (const includeSamples of [true, false]) {
      expect(await listJobs({ includeSamples })).toEqual([]);
      expect(await listJobSlugs({ includeSamples })).toEqual([]);
      expect(await getJob("mobile-engineer", { includeSamples })).toBeNull();
      expect(await listJobs({ department: "engineering", includeSamples })).toEqual([]);
    }
  });

  it("keeps every department, with counts from visible roles", async () => {
    const on = await listDepartments({ includeSamples: true });
    expect(on.length).toBeGreaterThan(0);
    expect(on.every((d) => d.count === 0)).toBe(true);
    const off = await listDepartments({ includeSamples: false });
    expect(off.length).toBe(on.length);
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

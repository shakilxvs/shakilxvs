import { describe, expect, it } from "vitest";
import { PROJECT_STATES } from "@/lib/db/schema";
import { markdownToDoc, serializeDoc } from "@/lib/rich-text";
import { projectSchema } from "@/modules/projects/admin-schema";
import { PROJECTS, PUBLIC_SEED_PROJECTS } from "@/modules/projects/content";
import { CONCEPT_PROJECTS, isConcept } from "@/modules/projects/concepts";
import { projectToRow, rowToProject, type ProjectRow } from "@/modules/projects/repo";
import { isRetiredProject } from "@/modules/projects/retired";
import { PROJECT_STATE_LABELS } from "@/modules/projects/types";
import { serviceSchema } from "@/modules/services/admin-schema";
import { PRACTICES } from "@/modules/services/content";
import { practiceToRow, rowToPractice, type ServiceRow } from "@/modules/services/repo";

const img = (n: number) => ({ path: `v1/portfolio/g${n}.png`, alt: `Screen ${n}`, width: 1600, height: 1000 });

const projectForm = (extra: Record<string, string> = {}) => ({
  title: "Clinic booking",
  slug: "clinic-booking",
  practice: "websites-platforms",
  client: "",
  industry: "",
  summary: "",
  body: "",
  liveUrl: "",
  ...extra,
});

describe("project editor schema (E5 fields)", () => {
  it("accepts and normalises the new fields", () => {
    const r = projectSchema.safeParse(
      projectForm({
        role: "  Design and build ",
        challenges: "Bookings came in by phone.",
        solutions: "An online booking flow.",
        gallery: JSON.stringify([img(1), img(2)]),
        repoUrl: "https://github.com/example/clinic",
        projectState: "maintained",
        relatedServices: "ai-automation, growth-marketing, ai-automation",
      }),
    );
    expect(r.success).toBe(true);
    // Long text is stored as the sanitized rich-text document, whatever was sent (here: plain text).
    expect(r.data).toMatchObject({
      role: "Design and build",
      challenges: serializeDoc(markdownToDoc("Bookings came in by phone.")),
      solutions: serializeDoc(markdownToDoc("An online booking flow.")),
      gallery: [img(1), img(2)],
      repoUrl: "https://github.com/example/clinic",
      projectState: "maintained",
      relatedServices: ["ai-automation", "growth-marketing"],
    });
  });

  it("defaults every new field to empty", () => {
    const r = projectSchema.safeParse(projectForm({ projectState: "", gallery: "" }));
    expect(r.success).toBe(true);
    expect(r.data).toMatchObject({ role: "", challenges: "", solutions: "", gallery: [], repoUrl: null, projectState: null, relatedServices: [] });
  });

  it.each([
    ["repoUrl", "http://github.com/x/y"],
    ["repoUrl", "github.com/x/y"],
    ["projectState", "shipped"],
    ["projectState", "published"],
    ["relatedServices", "Not A Slug"],
    ["gallery", "{not json"],
    ["gallery", JSON.stringify([{ path: "", alt: "", width: 1, height: 1 }])],
  ])("rejects %s = %s", (field, value) => {
    const r = projectSchema.safeParse(projectForm({ [field]: value }));
    expect(r.success).toBe(false);
    expect(r.error?.issues.some((i) => i.path[0] === field)).toBe(true);
  });

  it("caps the gallery and the related services", () => {
    const many = JSON.stringify(Array.from({ length: 25 }, (_, i) => img(i)));
    expect(projectSchema.safeParse(projectForm({ gallery: many })).success).toBe(false);
    expect(projectSchema.safeParse(projectForm({ relatedServices: "a,b,c,d,e,f,g" })).success).toBe(false);
  });

  it("labels every project state", () => {
    expect(Object.keys(PROJECT_STATE_LABELS).sort()).toEqual([...PROJECT_STATES].sort());
  });
});

describe("service editor schema (D3 fields)", () => {
  const base = { name: "Motion", slug: "motion", short: "", headline: "", lead: "" };

  it("accepts category, image, FAQs and related projects", () => {
    const r = serviceSchema.safeParse({
      ...base,
      category: " Build ",
      image: JSON.stringify(img(1)),
      faqs: JSON.stringify([
        { title: "How long?", text: "Four to six weeks." },
        { title: "", text: "" },
      ]),
      relatedProjects: "concept-homeware-storefront,waypoint-dentistry-website",
    });
    expect(r.success).toBe(true);
    expect(r.data).toMatchObject({
      category: "Build",
      image: img(1),
      faqs: [{ q: "How long?", a: "Four to six weeks." }],
      relatedProjects: ["concept-homeware-storefront", "waypoint-dentistry-website"],
    });
  });

  it("defaults the new fields to empty", () => {
    const r = serviceSchema.safeParse(base);
    expect(r.success).toBe(true);
    expect(r.data).toMatchObject({ category: "", image: null, faqs: [], relatedProjects: [] });
  });

  it.each([
    ["a question without an answer", JSON.stringify([{ title: "Why?", text: "" }])],
    ["an answer without a question", JSON.stringify([{ title: "", text: "Because." }])],
    ["an answer that is too long", JSON.stringify([{ title: "Why?", text: "x".repeat(1001) }])],
    ["too many questions", JSON.stringify(Array.from({ length: 13 }, (_, i) => ({ title: `Q${i}`, text: "A" })))],
  ])("rejects %s", (_label, faqs) => {
    const r = serviceSchema.safeParse({ ...base, faqs });
    expect(r.success).toBe(false);
  });

  it("rejects related projects that are not slugs", () => {
    expect(serviceSchema.safeParse({ ...base, relatedProjects: "../etc" }).success).toBe(false);
  });
});

describe("DB ↔ type mappers", () => {
  it("maps the new project columns to the public type", () => {
    const row = {
      ...projectToRow(PROJECTS[0]),
      id: crypto.randomUUID(),
      role: "Design and build",
      challenges: "First problem.\n\nSecond problem.",
      solutions: "The fix.",
      gallery: [img(1)],
      repoUrl: "https://github.com/example/x",
      projectState: "live",
      relatedServices: ["ai-automation"],
      seo: null,
      updatedBy: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    } as ProjectRow;
    expect(rowToProject(row)).toMatchObject({
      role: "Design and build",
      challenges: "First problem.\n\nSecond problem.",
      solutions: "The fix.",
      gallery: [img(1)],
      repoUrl: "https://github.com/example/x",
      projectState: "live",
      relatedServices: ["ai-automation"],
    });
  });

  it("round-trips a project through its row", () => {
    const p = { ...PROJECTS[0], role: "Build", challenges: "A.\n\nB.", solutions: "C.", gallery: [img(2)], repoUrl: "https://x.dev/r", projectState: "concept" as const, relatedServices: ["ai-automation"] };
    const row = projectToRow(p);
    expect(row).toMatchObject({ role: "Build", challenges: "A.\n\nB.", solutions: "C.", gallery: [img(2)], repoUrl: "https://x.dev/r", projectState: "concept", relatedServices: ["ai-automation"] });
    const back = rowToProject({ ...row, id: "x", seo: null, updatedBy: null, createdAt: new Date(), updatedAt: new Date() } as ProjectRow);
    expect(back).toMatchObject({ role: "Build", challenges: "A.\n\nB.", solutions: "C.", gallery: [img(2)], repoUrl: "https://x.dev/r", projectState: "concept", relatedServices: ["ai-automation"] });
  });

  it("maps the new service columns both ways", () => {
    const p = { ...PRACTICES[0], category: "Build", image: img(3), faqs: [{ q: "Q?", a: "A." }], relatedProjects: ["concept-homeware-storefront"] };
    const row = practiceToRow(p);
    expect(row).toMatchObject({ category: "Build", image: img(3), faqs: [{ q: "Q?", a: "A." }], relatedProjects: ["concept-homeware-storefront"] });
    const back = rowToPractice({ ...row, id: "x", seo: null, updatedBy: null, createdAt: new Date(), updatedAt: new Date() } as ServiceRow);
    expect(back).toMatchObject({ category: "Build", image: img(3), faqs: [{ q: "Q?", a: "A." }], relatedProjects: ["concept-homeware-storefront"] });
  });

  it("leaves the new fields empty in the seeds (no invented client facts)", () => {
    for (const p of PROJECTS) {
      expect(p).toMatchObject({ role: "", challenges: "", solutions: "", gallery: [], repoUrl: null, projectState: null, relatedServices: [] });
    }
    for (const p of PRACTICES) expect(p).toMatchObject({ category: "", image: null, faqs: [], relatedProjects: [] });
  });
});

describe("retired legacy store case studies (C16)", () => {
  const retired = PROJECTS.filter(isRetiredProject);

  it("retires the eighteen legacy store entries and nothing else", () => {
    expect(retired).toHaveLength(18);
    expect(retired.every((p) => !isConcept(p))).toBe(true);
    expect(retired.map((p) => p.slug)).toContain("emily-b-dermacosmetics-e-commerce-store");
    const kept = PROJECTS.filter((p) => !isRetiredProject(p)).map((p) => p.slug);
    expect(kept).toEqual(["waypoint-dentistry-website", "foolproofdoctor", ...CONCEPT_PROJECTS.map((p) => p.slug)]);
  });

  it("never retires a concept, whatever its title", () => {
    expect(isRetiredProject({ slug: "concept-x", title: "A Shopify Store", tags: ["Concept"] })).toBe(false);
    expect(isRetiredProject({ slug: "x", title: "A Shopify Store", tags: [] })).toBe(true);
  });

  it("keeps retired entries out of the no-database fallback", () => {
    expect(PUBLIC_SEED_PROJECTS.some(isRetiredProject)).toBe(false);
    expect(PUBLIC_SEED_PROJECTS).toHaveLength(PROJECTS.length - 18);
  });

  it("seeds retired entries as archived rows and the rest as published", () => {
    for (const p of PROJECTS) {
      const row = projectToRow(p);
      expect(row.status).toBe(isRetiredProject(p) ? "archived" : "published");
    }
  });
});

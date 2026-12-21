import { describe, expect, it } from "vitest";
import { getAdjacentProjects, getProject, listFeaturedProjects, listIndustries, listProjectSlugs, listProjects } from "@/modules/projects";
import { listPracticeSlugs } from "@/modules/services";

describe("projects queries", () => {
  it("lists projects in display order", async () => {
    const all = await listProjects();
    expect(all.length).toBeGreaterThan(0);
    const orders = all.map((p) => p.order);
    expect(orders).toEqual([...orders].sort((a, b) => a - b));
  });

  it("only uses known practices and has a screenshot for each project", async () => {
    const practices = new Set(await listPracticeSlugs());
    for (const p of await listProjects()) {
      expect(practices.has(p.practice)).toBe(true);
      expect(p.image.path).toMatch(/^v\d+\//);
      expect(p.image.alt).toBeTruthy();
      expect(p.image.width).toBeGreaterThan(0);
      expect(p.image.height).toBeGreaterThan(0);
      if (p.liveUrl) expect(() => new URL(p.liveUrl as string)).not.toThrow();
    }
  });

  it("filters by practice and by industry", async () => {
    const commerce = await listProjects({ practice: "commerce-engineering" });
    expect(commerce.length).toBeGreaterThan(0);
    expect(commerce.every((p) => p.practice === "commerce-engineering")).toBe(true);
    expect(await listProjects({ practice: "no-such-practice" })).toEqual([]);

    const [first] = await listIndustries();
    const byIndustry = await listProjects({ industry: first.name });
    expect(byIndustry).toHaveLength(first.count);
  });

  it("returns unique slugs that resolve, and null for unknown ones", async () => {
    const slugs = await listProjectSlugs();
    expect(new Set(slugs).size).toBe(slugs.length);
    for (const slug of slugs) expect((await getProject(slug))?.slug).toBe(slug);
    expect(await getProject("nope")).toBeNull();
  });

  it("returns featured projects up to the limit", async () => {
    const featured = await listFeaturedProjects(2);
    expect(featured.length).toBeLessThanOrEqual(2);
    expect(featured.every((p) => p.featured)).toBe(true);
  });

  it("finds neighbours, wrapping next at the end", async () => {
    const slugs = await listProjectSlugs();
    const first = await getAdjacentProjects(slugs[0]);
    expect(first.prev).toBeNull();
    expect(first.next?.slug).toBe(slugs[1] ?? slugs[0]);

    const last = await getAdjacentProjects(slugs[slugs.length - 1]);
    expect(last.prev?.slug).toBe(slugs.length > 1 ? slugs[slugs.length - 2] : undefined);
    expect(last.next?.slug).toBe(slugs[0]);

    expect(await getAdjacentProjects("nope")).toEqual({ prev: null, next: null });
  });

  it("counts industries, most common first", async () => {
    const industries = await listIndustries();
    const total = industries.reduce((n, i) => n + i.count, 0);
    expect(total).toBe((await listProjects()).length);
    for (let i = 1; i < industries.length; i++) expect(industries[i - 1].count).toBeGreaterThanOrEqual(industries[i].count);
  });
});

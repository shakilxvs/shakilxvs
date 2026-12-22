import { describe, expect, it } from "vitest";
import { getPractice, getServiceExtras, listPracticeSlugs, listPractices, practiceName, practicePastel } from "@/modules/services";

describe("services queries", () => {
  it("lists the six practices in display order", async () => {
    const practices = await listPractices();
    expect(practices).toHaveLength(6);
    expect(practices.map((p) => p.order)).toEqual([...practices.map((p) => p.order)].sort((a, b) => a - b));
    expect(practices[0].slug).toBe("product-engineering");
  });

  it("gives each practice the fields its page needs", async () => {
    for (const p of await listPractices()) {
      expect(p.slug).toMatch(/^[a-z0-9-]+$/);
      expect(p.name && p.lead && p.headline && p.short).toBeTruthy();
      expect(p.includes.length).toBeGreaterThan(0);
      expect(p.deliverables.length).toBeGreaterThan(0);
      expect(p.pastel).toBeGreaterThanOrEqual(1);
      expect(p.pastel).toBeLessThanOrEqual(6);
    }
  });

  it("returns slugs that are unique and resolvable", async () => {
    const slugs = await listPracticeSlugs();
    expect(new Set(slugs).size).toBe(slugs.length);
    for (const slug of slugs) expect((await getPractice(slug))?.slug).toBe(slug);
  });

  it("returns null for an unknown practice", async () => {
    expect(await getPractice("nope")).toBeNull();
  });

  it("exposes process, FAQs and advisory", async () => {
    const extras = await getServiceExtras();
    expect(extras.process).toHaveLength(4);
    expect(extras.faqs.length).toBeGreaterThan(0);
    for (const f of extras.faqs) expect(f.q && f.a).toBeTruthy();
    expect(extras.advisory.title).toBe("Advisory");
  });

  it("maps slugs to names and pastels, with safe fallbacks", () => {
    expect(practiceName("commerce-engineering")).toBe("Commerce Engineering");
    expect(practiceName("unknown")).toBe("unknown");
    expect(practicePastel("creative-studio")).toBe(6);
    expect(practicePastel("unknown")).toBe(1);
  });
});

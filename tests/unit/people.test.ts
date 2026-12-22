import { describe, expect, it } from "vitest";
import { disciplineName, getFounder, getPerson, listDisciplines, listPeople, listPersonHandles } from "@/modules/people";
import { SAMPLE_PEOPLE } from "@/modules/people/content";

const SAMPLE_HANDLES = ["hannah-brooks", "daniel-okafor", "samuel-mensah", "mei-lin-tan", "marco-ferri"];

describe("people queries", () => {
  it("returns the founder, with real socials and a profile handle", async () => {
    const f = await getFounder();
    expect(f.handle).toBe("shakil");
    expect(f.isFounder).toBe(true);
    expect(f.sample).toBeFalsy();
    expect(f.socials.length).toBeGreaterThan(0);
  });

  it("lists only the founder when sample content is off", async () => {
    const people = await listPeople({ includeSamples: false });
    expect(people.map((p) => p.handle)).toEqual(["shakil"]);
  });

  it("adds the five sample members when sample content is on, founder first", async () => {
    const people = await listPeople({ includeSamples: true });
    expect(people[0]?.isFounder).toBe(true);
    expect(people.filter((p) => p.sample).map((p) => p.handle)).toEqual(SAMPLE_HANDLES);
  });

  it("keeps sample members generic: no brackets, no socials, a real photo", () => {
    expect(SAMPLE_PEOPLE).toHaveLength(5);
    for (const p of SAMPLE_PEOPLE) {
      expect(p.sample).toBe(true);
      expect(`${p.name} ${p.role} ${p.bio}`).not.toMatch(/\[|\]/);
      expect(p.socials).toEqual([]);
      expect(p.photo).toBeTruthy();
    }
  });

  it("filters by discipline", async () => {
    const eng = await listPeople({ discipline: "engineering", includeSamples: true });
    expect(eng.every((p) => p.discipline === "engineering")).toBe(true);
    expect(eng.map((p) => p.handle)).toEqual(["shakil", "daniel-okafor", "marco-ferri"]);
  });

  it("gives sample members a profile page while sample content is on (the default)", async () => {
    expect(await listPersonHandles()).toEqual(expect.arrayContaining(["shakil", ...SAMPLE_HANDLES]));
    expect(await getPerson("hannah-brooks")).not.toBeNull();
    expect(await getPerson("shakil")).not.toBeNull();
    expect(await getPerson("nobody")).toBeNull();
  });

  it("counts disciplines from visible people only", async () => {
    const off = await listDisciplines({ includeSamples: false });
    expect(off).toEqual([{ slug: "engineering", name: "Engineering", count: 1 }]);
    const on = await listDisciplines({ includeSamples: true });
    expect(on.map((d) => [d.slug, d.count])).toEqual([
      ["engineering", 3],
      ["design", 1],
      ["growth", 1],
      ["operations", 1],
    ]);
    expect(disciplineName("ai-automation")).toBe("AI & Automation");
  });
});

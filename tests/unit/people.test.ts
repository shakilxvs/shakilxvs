import { describe, expect, it } from "vitest";
import { disciplineName, getFounder, getPerson, listDisciplines, listPeople, listPersonHandles } from "@/modules/people";

describe("people queries", () => {
  it("returns the founder, with real socials and a profile handle", async () => {
    const f = await getFounder();
    expect(f.handle).toBe("shakil");
    expect(f.isFounder).toBe(true);
    expect(f.placeholder).toBeFalsy();
    expect(f.socials.length).toBeGreaterThan(0);
  });

  it("lists only the founder when placeholders are off", async () => {
    const people = await listPeople({ includePlaceholders: false });
    expect(people.map((p) => p.handle)).toEqual(["shakil"]);
  });

  it("adds labelled placeholder members when placeholders are on, founder first", async () => {
    const people = await listPeople({ includePlaceholders: true });
    expect(people[0]?.isFounder).toBe(true);
    const slots = people.filter((p) => p.placeholder);
    expect(slots.length).toBe(6);
    for (const s of slots) {
      expect(s.name).toBe("[Team member]");
      expect(s.role).toBe("[Role]");
    }
  });

  it("filters by discipline", async () => {
    const eng = await listPeople({ discipline: "engineering", includePlaceholders: true });
    expect(eng.every((p) => p.discipline === "engineering")).toBe(true);
    expect(eng.length).toBe(3);
  });

  it("gives placeholders no profile page", async () => {
    expect(await listPersonHandles()).toEqual(["shakil"]);
    expect(await getPerson("placeholder-1")).toBeNull();
    expect(await getPerson("shakil")).not.toBeNull();
    expect(await getPerson("nobody")).toBeNull();
  });

  it("counts disciplines from visible people only", async () => {
    const off = await listDisciplines({ includePlaceholders: false });
    expect(off).toEqual([{ slug: "engineering", name: "Engineering", count: 1 }]);
    const on = await listDisciplines({ includePlaceholders: true });
    expect(on.map((d) => [d.slug, d.count])).toEqual([
      ["engineering", 3],
      ["design", 1],
      ["ai-automation", 1],
      ["growth", 1],
      ["creative", 1],
    ]);
    expect(disciplineName("ai-automation")).toBe("AI & Automation");
  });
});

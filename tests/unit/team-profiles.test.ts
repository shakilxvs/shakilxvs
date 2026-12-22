import { describe, expect, it } from "vitest";
import { z } from "zod";
import { setEmailCopy } from "../../emails/_components/copy";
import { renderTemplate, TEMPLATES } from "@/modules/email/templates";
import { experienceDates, monthLabel } from "@/modules/people/experience-dates";
import { describeExperience, describeProjects, describeTech, profileExtrasFields } from "@/modules/people/profile-extras";
import { homeTeam } from "@/modules/site/sections/home.defs";
import { schemaForField } from "@/modules/site/fields";

// Team profiles (audit rows F4, K3, E2): profile extras validation, the profile emails and the
// home team section's fields. Pure functions only; the flows are in the integration test.
const extras = z.object(profileExtrasFields);
const parse = (v: Record<string, string>) => extras.safeParse({ skills: "", technologies: "[]", experience: "[]", projects: "[]", ...v });

describe("profile extras", () => {
  it("keeps known technologies once, in order, as their catalogue keys, and drops unknown ones", () => {
    const r = parse({ technologies: JSON.stringify(["nextjs", "react", "nextdotjs", "not-a-tech"]) });
    expect(r.success && r.data.technologies).toEqual(["nextdotjs", "react"]);
    expect(describeTech(["nextdotjs", "react"])).toBe("Next.js, React");
  });

  it("reads skills one per line", () => {
    const r = parse({ skills: "Design systems\n\nCopywriting\n" });
    expect(r.success && r.data.skills).toEqual(["Design systems", "Copywriting"]);
  });

  it("checks experience months: an end before the start is refused, an open end is Present", () => {
    const ok = parse({ experience: JSON.stringify([{ role: "Designer", org: "Acme", start: "2022-03", end: "", summary: "" }]) });
    expect(ok.success).toBe(true);
    const bad = parse({ experience: JSON.stringify([{ role: "Designer", org: "Acme", start: "2024-03", end: "2023-01", summary: "" }]) });
    expect(bad.success).toBe(false);
    const notMonth = parse({ experience: JSON.stringify([{ role: "Designer", org: "", start: "March 2022", end: "", summary: "" }]) });
    expect(notMonth.success).toBe(false);
    expect(monthLabel("2022-03")).toBe("Mar 2022");
    expect(experienceDates({ start: "2022-03", end: "" }, "Now")).toBe("Mar 2022 – Now");
    expect(describeExperience([{ role: "Designer", org: "Acme", start: "2022-03", end: "2024-01", summary: "UI" }])).toBe("Designer, Acme (Mar 2022 – Jan 2024): UI");
  });

  it("projects: work items by slug (once), free entries with an https link only", () => {
    const r = parse({
      projects: JSON.stringify([
        { kind: "work", slug: "acme-site" },
        { kind: "work", slug: "acme-site" },
        { kind: "free", title: "Side app", url: "https://example.com/app", year: "2024", summary: "A habit tracker." },
      ]),
    });
    expect(r.success && r.data.projects).toEqual([
      { kind: "work", slug: "acme-site" },
      { kind: "free", title: "Side app", url: "https://example.com/app", year: "2024", summary: "A habit tracker." },
    ]);
    const js = parse({ projects: JSON.stringify([{ kind: "free", title: "X", url: "javascript:alert(1)", year: "", summary: "" }]) });
    expect(js.success).toBe(false);
    expect(describeProjects([{ kind: "work", slug: "acme-site" }], [{ slug: "acme-site", title: "Acme site" }])).toBe("Acme site (studio project)");
  });
});

describe("profile emails", () => {
  // Placeholders and brand casing are checked for every template in email-text.test.ts.
  it("say 'profile' or 'profile changes', and take the owner's wording where set", async () => {
    const p = TEMPLATES["profile-approved"].component.PreviewProps;
    expect((await renderTemplate("profile-approved", { ...p, what: "profile" })).subject).toBe("Approved: your profile | shakilxvs");
    setEmailCopy({ "profile-approved": { subject: "You're live, {first}", heading: "  " } });
    try {
      const r = await renderTemplate("profile-approved", p);
      expect(r.subject).toBe("You're live, Rafi");
      // A blank override keeps the built-in heading.
      expect(r.html).toContain("Approved: your profile changes");
    } finally {
      setEmailCopy(undefined);
    }
  });

  it("the review alert lists what changed", async () => {
    const r = await renderTemplate("profile-review-alert", { ...TEMPLATES["profile-review-alert"].component.PreviewProps, changed: ["Skills", "Projects"] });
    expect(r.subject).toBe("Rafi Hasan sent profile changes for approval");
    expect(r.text).toContain("Skills, Projects");
  });
});

describe("home team section", () => {
  it("stores picked people as handles, in order, and validates them", () => {
    const schema = z.object(Object.fromEntries(homeTeam.fields.map((f) => [f.key, schemaForField(f)])));
    const ok = schema.safeParse({ ...homeTeam.defaults, members: [{ person: "rafi" }, { person: "shakil" }] });
    expect(ok.success && ok.data.members).toEqual([{ person: "rafi" }, { person: "shakil" }]);
    expect(schema.safeParse({ ...homeTeam.defaults, members: [{ person: "<script>" }] }).success).toBe(false);
  });
});

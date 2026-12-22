import { describe, expect, it } from "vitest";
import { SITE } from "@/lib/site";
import { organizationLd } from "@/lib/seo/jsonld";
import { profileUrl, socialPlatform, socialProfilesFrom } from "@/modules/settings/social";
import { LIBRARY_TYPES, sectionDef, systemPage } from "@/modules/site/sections/registry";

describe("socialProfilesFrom", () => {
  it("keeps the owner's order and adds a platform key", () => {
    const out = socialProfilesFrom(
      [
        { label: "LinkedIn", href: "https://www.linkedin.com/in/someone" },
        { label: "GitHub", href: "https://github.com/someone" },
        { label: "Portfolio", href: "https://someone.example" },
        { label: "Twitter", href: "https://twitter.com/someone" },
      ],
      SITE.socials,
    );
    expect(out.map((p) => [p.label, p.platform])).toEqual([
      ["LinkedIn", "linkedin"],
      ["GitHub", "github"],
      ["Portfolio", "website"],
      ["Twitter", "x"],
    ]);
  });

  it("drops unlabelled, non-https and duplicate links", () => {
    const out = socialProfilesFrom(
      [
        { label: "", href: "https://github.com/a" },
        { label: "Mail", href: "mailto:hey@example.com" },
        { label: "Old", href: "http://example.com" },
        { label: "Bad", href: "javascript:alert(1)" },
        { label: "Creds", href: "https://u:p@example.com" },
        { label: "Instagram", href: "https://instagram.com/a" },
        { label: "Instagram again", href: "https://instagram.com/a" },
      ],
      SITE.socials,
    );
    expect(out).toEqual([{ label: "Instagram", href: "https://instagram.com/a", platform: "instagram" }]);
  });

  it("falls back to SITE.socials when Settings has none (or none valid)", () => {
    const fallback = SITE.socials.map((s) => s.href);
    for (const links of [[], null, undefined, [{ label: "Mail", href: "mailto:a@b.co" }]]) {
      expect(socialProfilesFrom(links, SITE.socials).map((p) => p.href)).toEqual(fallback.map((h) => new URL(h).toString()));
    }
  });
});

describe("profile helpers", () => {
  it("detects platforms by host only", () => {
    expect(socialPlatform("https://x.com/a")).toBe("x");
    expect(socialPlatform("https://m.facebook.com/a")).toBe("facebook");
    expect(socialPlatform("https://youtu.be/a")).toBe("youtube");
    expect(socialPlatform("https://evil.example/github.com")).toBe("website");
    expect(socialPlatform("nope")).toBe("website");
  });

  it("accepts only https profile links", () => {
    expect(profileUrl(" https://github.com/a ")).toBe("https://github.com/a");
    expect(profileUrl("github.com/a")).toBeNull();
    expect(profileUrl("https://localhost/a")).toBeNull();
  });
});

describe("Organization JSON-LD", () => {
  it("uses the given profiles for sameAs, else SITE.socials", () => {
    expect(organizationLd(["https://github.com/a"]).sameAs).toEqual(["https://github.com/a"]);
    expect(organizationLd().sameAs).toEqual(SITE.socials.map((s) => s.href));
  });
});

describe("Social presence block", () => {
  it("is a library block with valid defaults, seeded on the contact page", () => {
    const def = sectionDef("social_presence");
    expect(def?.label).toBe("Social presence");
    expect(LIBRARY_TYPES).toContain("social_presence");
    expect(systemPage("contact")?.sections.map((s) => s.type)).toEqual(["contact.main", "social_presence"]);
  });
});

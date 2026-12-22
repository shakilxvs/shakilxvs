import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { HeroArt } from "@/components/tech/hero-art";
import { HERO_ART } from "@/components/tech/hero-art-kinds";
import { projectSchema, studioTagField } from "@/modules/projects/admin-schema";
import { PUBLIC_SEED_PROJECTS } from "@/modules/projects/content";
import { isConcept } from "@/modules/projects/concepts";
import { DEFAULT_STUDIO_TAG, studioTagOf } from "@/modules/projects/types";
import { cleanStrings } from "@/modules/site/drafts";
import { careersHero } from "@/modules/site/sections/careers.defs";
import { contactMain } from "@/modules/site/sections/contact.defs";
import { servicesHero } from "@/modules/site/sections/services.defs";
import { workGrid } from "@/modules/site/sections/work.defs";
import { resolveStrings, STRING_DEFS } from "@/modules/site/strings";

// Strict audit: /work said every entry was "live for real clients" while most are studio builds,
// and four pages (contact, careers, services, payment) had no visual.

describe("the Studio build tag", () => {
  const base = { client: "", studioTag: "", showStudioTag: true };

  it("shows only on a project without a client, in the owner's words, unless hidden", () => {
    expect(studioTagOf(base)).toBe(DEFAULT_STUDIO_TAG);
    expect(DEFAULT_STUDIO_TAG).toBe("Studio build");
    expect(studioTagOf({ ...base, studioTag: "  Own product " })).toBe("Own product");
    expect(studioTagOf({ ...base, showStudioTag: false })).toBeNull();
    expect(studioTagOf({ ...base, client: "Waypoint Dentistry" })).toBeNull();
    expect(studioTagOf({ ...base, client: "  " })).toBe(DEFAULT_STUDIO_TAG);
    // An entry cached before the columns existed reads as the defaults.
    expect(studioTagOf({ client: "" })).toBe(DEFAULT_STUDIO_TAG);
  });

  it("lands on exactly the studio builds of the seed, never on a client project", () => {
    const tagged = PUBLIC_SEED_PROJECTS.filter((p) => studioTagOf(p));
    expect(tagged.length).toBeGreaterThan(0);
    for (const p of tagged) expect(isConcept(p), p.slug).toBe(true);
    for (const p of PUBLIC_SEED_PROJECTS.filter((x) => !isConcept(x))) expect(p.client.trim(), p.slug).not.toBe("");
  });

  it("refuses sample, placeholder or concept wording in the admin", () => {
    for (const bad of ["Sample", "Concept", "concept build", "Placeholder work", "Samples"]) {
      expect(studioTagField.safeParse(bad).success, bad).toBe(false);
    }
    for (const ok of ["", "Studio build", "Own product", "Exploration", "Conceptual art"]) {
      expect(studioTagField.safeParse(ok).success, ok).toBe(true);
    }
    expect(studioTagField.safeParse("x".repeat(41)).success).toBe(false);
  });

  it("is saved from the project editor: unticked hides it", () => {
    const form = {
      title: "Homeware",
      slug: "homeware-storefront",
      practice: "commerce-engineering",
      client: "",
      industry: "",
      summary: "",
      body: "",
      liveUrl: "",
      studioTag: "Own product",
    };
    const hidden = projectSchema.safeParse(form);
    expect(hidden.success && hidden.data).toMatchObject({ studioTag: "Own product", showStudioTag: false });
    const shown = projectSchema.safeParse({ ...form, showStudioTag: "on" });
    expect(shown.success && shown.data).toMatchObject({ showStudioTag: true });
  });
});

describe("the /work intro", () => {
  it("says what the list is: client launches and studio builds", () => {
    expect(workGrid.defaults.lead).toBe("Client launches and studio builds.");
    expect(JSON.stringify(workGrid.defaults)).not.toMatch(/real clients|concept|sample/i);
    expect(STRING_DEFS["service.related_lead"].default).not.toMatch(/real clients/i);
  });
});

describe("page hero drawings", () => {
  const html = (kind: string, stack: string[] = []) => renderToStaticMarkup(createElement(HeroArt, { kind, stack }));

  it.each(HERO_ART.filter((o) => o.value !== "none").map((o) => o.value))("draws %s as a decorative svg", (kind) => {
    const out = html(kind, ["github", "figma", "notion", "linear", "zoom"]);
    expect(out).toMatch(new RegExp(`^<svg[^>]*data-art="${kind}"`));
    expect(out).toContain('aria-hidden="true"');
    expect(out).not.toMatch(/NaN|undefined|sample|placeholder|concept/i);
  });

  it("draws nothing for “No drawing” or an unknown kind, and copes with no logos", () => {
    expect(html("none")).toBe("");
    expect(html("bogus")).toBe("");
    for (const o of HERO_ART) if (o.value !== "none") expect(html(o.value, [])).toContain("<svg");
  });

  it("is on by default on services, contact and careers, and editable there", () => {
    expect(servicesHero.defaults.art).toBe("build");
    expect(contactMain.defaults.art).toBe("brief");
    expect(careersHero.defaults.art).toBe("team");
    for (const def of [servicesHero, contactMain, careersHero]) {
      const keys = def.fields.map((f) => f.key);
      expect(keys, def.type).toEqual(expect.arrayContaining(["art", "artStack"]));
    }
    // Careers can still show its team hub card instead.
    const art = careersHero.fields.find((f) => f.key === "art");
    expect(art?.kind === "select" && art.options.map((o) => o.value)).toContain("hub");
  });

  it("on the payment page, is a show or hide choice under Texts", () => {
    const def = STRING_DEFS["payment.art"];
    expect(def.default).toBe("show");
    expect(def.options.map((o) => o.value)).toEqual(["show", "hide"]);
    expect(resolveStrings({ "payment.art": "hide" })["payment.art"]).toBe("hide");
    // Anything else reads as the default, and is not stored.
    expect(resolveStrings({ "payment.art": "bogus" })["payment.art"]).toBe("show");
    expect(cleanStrings({ "payment.art": "bogus", "payment.hero": "Pay us" })).toEqual({ "payment.hero": "Pay us" });
    expect(cleanStrings({ "payment.art": "hide" })).toEqual({ "payment.art": "hide" });
  });
});

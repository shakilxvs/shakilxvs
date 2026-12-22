import { readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { SYSTEM_COPY } from "@/lib/copy/system";
import { draftSchema, sectionProblems } from "@/modules/site/admin-schema";
import { DEFAULT_ERRORS } from "@/modules/site/globals";
import { isSafeHref, parseProps } from "@/modules/site/fields";
import {
  DEFAULT_FOOTER,
  DEFAULT_NAV,
  GLOBAL_KEYS,
  GLOBALS,
  copyrightLine,
  editableGlobal,
  navRules,
  parseGlobal,
  resolveGlobal,
  visibleFooterColumns,
} from "@/modules/site/globals";
import { seedPage, seedSnapshot } from "@/modules/site/seed-pages";
import { toEmbedUrl } from "@/modules/site/sections/blocks.defs";
import { LIBRARY_TYPES, SECTION_DEFS, SYSTEM_PAGES, sectionDef, sectionTypesFor } from "@/modules/site/sections/registry";
import { ROUTE_SLUGS, RESERVED_SLUGS, slugProblem } from "@/modules/site/slugs";
import { STRING_DEFS, STRING_KEYS, fmt, resolveStrings, t } from "@/modules/site/strings";
import { DEFAULT_THEME, contrastIssues, contrastRatio, resolveTheme, themeCss, themeSchema } from "@/modules/site/theme";

describe("section schemas", () => {
  it("has unique section types", () => {
    const types = SECTION_DEFS.map((d) => d.type);
    expect(new Set(types).size).toBe(types.length);
  });

  it.each(SECTION_DEFS.map((d) => [d.type, d] as const))("%s: its defaults pass its own schema", (_type, def) => {
    const r = parseProps(def.fields, def.defaults, def.defaults);
    expect(r.ok ? [] : r.errors).toEqual([]);
  });

  it.each(SYSTEM_PAGES.map((p) => [p.slug, p] as const))("built-in page %s seeds only valid, known sections", (_slug, p) => {
    const snap = seedSnapshot(p);
    expect(snap.sections.length).toBeGreaterThan(0);
    for (const s of snap.sections) expect(sectionDef(s.type), s.type).toBeDefined();
    expect(sectionProblems(snap.sections.map((s) => ({ ...s, id: crypto.randomUUID() })))).toEqual([]);
  });

  it("has a seed for every public page and none for unknown slugs", () => {
    for (const slug of ["home", "services", "work", "about", "team", "careers", "insights", "log", "contact", "privacy", "terms", "shop"]) {
      expect(seedPage(slug), slug).not.toBeNull();
    }
    expect(seedPage("nope")).toBeNull();
  });

  it("offers library blocks on every page and a page's own types only on that page", () => {
    const lib = ["rich_text", "image_text", "gallery", "cta", "faq", "stats", "logos", "testimonials", "embed", "spacer"];
    for (const type of lib) expect(LIBRARY_TYPES).toContain(type);
    const home = sectionTypesFor("home").map((d) => d.type);
    expect(home).toContain("home.hero");
    expect(home).toContain("rich_text");
    expect(sectionTypesFor("my-landing").map((d) => d.type)).not.toContain("home.hero");
  });

  it("rejects unsafe links in section props", () => {
    const def = sectionDef("cta")!;
    const linkKey = def.fields.find((f) => f.kind === "link")?.key;
    expect(linkKey).toBeDefined();
    const bad = parseProps(def.fields, def.defaults, { [linkKey!]: { label: "Go", href: "javascript:alert(1)" } });
    expect(bad.ok).toBe(false);
    expect(isSafeHref("/about")).toBe(true);
    expect(isSafeHref("https://example.com/x")).toBe(true);
    expect(isSafeHref("mailto:hey@example.com")).toBe(true);
    expect(isSafeHref("//evil.example")).toBe(false);
    expect(isSafeHref("data:text/html,hi")).toBe(false);
  });

  it("validates a draft's shape but not its field content", () => {
    const sections = [{ id: crypto.randomUUID(), type: "rich_text", props: { body: 1 }, visible: true }];
    const ok = draftSchema.safeParse({ title: "Landing", seo: {}, sections });
    expect(ok.success).toBe(true);
    expect(sectionProblems(sections)).toHaveLength(1);
    expect(draftSchema.safeParse({ title: "x", seo: {}, sections: [{ ...sections[0], type: "made.up" }] }).success).toBe(false);
    expect(draftSchema.safeParse({ title: "x", seo: {}, sections: [sections[0], sections[0]] }).success).toBe(false);
  });
});

describe("embeds", () => {
  it("turns watch links into privacy-friendly players and refuses other hosts", () => {
    expect(toEmbedUrl("https://www.youtube.com/watch?v=dQw4w9WgXcQ")).toMatch(/^https:\/\/www\.youtube-nocookie\.com\/embed\/dQw4w9WgXcQ/);
    expect(toEmbedUrl("https://vimeo.com/76979871")).toMatch(/^https:\/\/player\.vimeo\.com\/video\/76979871/);
    expect(toEmbedUrl("https://evil.example/embed")).toBeNull();
    expect(toEmbedUrl("https://www.google.com/search?q=x")).toBeNull();
    expect(toEmbedUrl("javascript:alert(1)")).toBeNull();
  });
});

describe("nav rules", () => {
  it("accepts today's menus", () => {
    expect(navRules(DEFAULT_NAV, DEFAULT_FOOTER)).toEqual([]);
  });

  it("keeps Careers out of the header and in the footer", () => {
    const nav = { ...DEFAULT_NAV, items: [...DEFAULT_NAV.items, { label: "Careers", href: "/careers", children: [] }] };
    expect(navRules(nav, null)).toHaveLength(1);
    const footer = { ...DEFAULT_FOOTER, columns: DEFAULT_FOOTER.columns.map((c) => ({ ...c, links: c.links.filter((l) => l.href !== "/careers") })) };
    expect(navRules(null, footer)).toHaveLength(1);
  });

  it("keeps the shop link out of the header, including sub-items and the button", () => {
    const sub = { ...DEFAULT_NAV, items: [{ label: "More", href: "/about", children: [{ label: "Shop", href: "/shop" }] }] };
    expect(navRules(sub, null)).toHaveLength(1);
    expect(navRules({ ...DEFAULT_NAV, cta: { label: "Buy", href: "/shop/x" } }, null)).toHaveLength(1);
  });

  it("shows the footer shop link only while the shop is on, pointed at the shop home", () => {
    const off = visibleFooterColumns(DEFAULT_FOOTER, false, "https://shop.example.com/");
    expect(off.flatMap((c) => c.links).some((l) => l.label === "Shop")).toBe(false);
    const on = visibleFooterColumns(DEFAULT_FOOTER, true, "https://shop.example.com/");
    expect(on[0].links.at(-1)).toEqual({ label: "Shop", href: "https://shop.example.com/" });
  });

  it("refuses a saved menu that breaks a rule", () => {
    const r = parseGlobal("nav", { ...DEFAULT_NAV, items: [{ label: "Jobs", href: "/careers", children: [] }] });
    expect(r.ok).toBe(false);
  });

  it("fills {year} in the copyright line", () => {
    expect(copyrightLine(DEFAULT_FOOTER.copyright, 2031)).toBe("© 2031 shakilxvs. Founded by Shakil Ahmed.");
  });
});

describe("globals", () => {
  it.each(GLOBAL_KEYS)("%s: defaults round-trip through the editor and validation", (key) => {
    const r = parseGlobal(key, editableGlobal(key, null));
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.value).toEqual(GLOBALS[key].defaults);
  });

  it("falls back to the default for missing or broken stored values", () => {
    expect(resolveGlobal("nav", null)).toEqual(DEFAULT_NAV);
    expect(resolveGlobal("nav", { items: "garbage" })).toEqual(DEFAULT_NAV);
    expect(resolveGlobal("footer", { tagline: "New line" }).tagline).toBe("New line");
  });
});

describe("strings", () => {
  it("uses the default when there is no override or it is blank", () => {
    const s = resolveStrings({ "nav.menu_open": "   ", "form.newsletter.submit": "Join" });
    expect(s["nav.menu_open"]).toBe(STRING_DEFS["nav.menu_open"].default);
    expect(s["form.newsletter.submit"]).toBe("Join");
    expect(Object.keys(s)).toHaveLength(STRING_KEYS.length);
  });

  it("ignores unknown keys and falls back to the key itself in t()", () => {
    expect(resolveStrings({ "not.a.key": "x" } as Record<string, string>)).not.toHaveProperty("not.a.key");
    expect(t({}, "a11y.skip_to_content")).toBe("Skip to content");
    expect(t({}, "missing.key")).toBe("missing.key");
  });

  it("fills placeholders and leaves unknown ones", () => {
    expect(fmt("Step {n} of {total}", { n: 2, total: 5 })).toBe("Step 2 of 5");
    expect(fmt("Hi {name}", {})).toBe("Hi {name}");
  });
});

describe("theme", () => {
  it("emits no CSS for the default theme", () => {
    expect(themeCss(DEFAULT_THEME)).toBe("");
    expect(themeCss(resolveTheme(null))).toBe("");
  });

  it("emits only what changed", () => {
    const t1 = { ...DEFAULT_THEME, light: { ...DEFAULT_THEME.light, accent: "#cc0055" } };
    expect(themeCss(t1)).toBe("html:root{--accent:#cc0055}");
    const t2 = { ...DEFAULT_THEME, fonts: { display: "fraunces" as const, body: "inter" as const }, typeScale: 1.1 };
    expect(themeCss(t2)).toContain(`--f-display:"Fraunces","Fraunces Fallback"`);
    expect(themeCss(t2)).toContain("--type-scale:1.1");
    const t3 = { ...DEFAULT_THEME, dark: { ...DEFAULT_THEME.dark, bg: "#000000" } };
    expect(themeCss(t3)).toContain('html:root[data-theme="dark"]{--bg:#000000}');
    expect(themeCss(t3)).toContain("prefers-color-scheme:dark");
  });

  it("rejects values that could break out of the style tag", () => {
    const bad = { ...DEFAULT_THEME, light: { ...DEFAULT_THEME.light, accent: "red}</style><script>" } };
    expect(themeSchema.safeParse(bad).success).toBe(false);
    expect(resolveTheme(bad)).toEqual(DEFAULT_THEME);
  });

  it("computes WCAG contrast and flags pairs under AA", () => {
    expect(contrastRatio("#000000", "#ffffff")).toBeCloseTo(21, 0);
    expect(contrastRatio("#777777", "#777777")).toBeCloseTo(1, 5);
    expect(contrastIssues(DEFAULT_THEME)).toEqual([]);
    const low = { ...DEFAULT_THEME, light: { ...DEFAULT_THEME.light, ink: "#bbbbbb" } };
    const issues = contrastIssues(low);
    expect(issues.some((i) => i.mode === "light" && i.fg === "ink" && i.ratio < 4.5)).toBe(true);
  });
});

describe("custom page slugs", () => {
  it("reserves every top-level route of the app", () => {
    const app = join(process.cwd(), "src/app");
    const dirs = readdirSync(app, { withFileTypes: true })
      .filter((d) => d.isDirectory())
      .flatMap((d) => (d.name.startsWith("(") ? readdirSync(join(app, d.name), { withFileTypes: true }).filter((x) => x.isDirectory()).map((x) => x.name) : [d.name]))
      .filter((n) => !n.startsWith("[") && !n.startsWith("_"));
    for (const d of dirs) expect(ROUTE_SLUGS as readonly string[], d).toContain(d);
  });

  it("refuses reserved, malformed and built-in slugs", () => {
    expect(slugProblem("launch-offer")).toBeNull();
    expect(slugProblem("admin")).not.toBeNull();
    expect(slugProblem("home")).not.toBeNull();
    expect(slugProblem("Bad Slug")).not.toBeNull();
    expect(slugProblem("a--b")).not.toBeNull();
    expect(RESERVED_SLUGS.has("about")).toBe(true);
  });

  it("refuses paths the legacy-site redirects answer", () => {
    for (const slug of ["projects", "blog", "reviews", "apps", "files"]) expect(slugProblem(slug), slug).not.toBeNull();
  });
});

describe("Phase 11 fold", () => {
  it("logo strips take the Settings heading unless a page sets its own", () => {
    expect(sectionDef("logos")!.defaults.title).toBe("");
    for (const slug of ["home", "about", "work"]) {
      const strip = seedPage(slug)!.sections.find((x) => x.type === "logos");
      expect(strip, slug).toBeDefined();
      expect((strip!.props as { title: string }).title, slug).toBe("");
    }
  });

  it("error-page defaults are the shared system copy", () => {
    expect(DEFAULT_ERRORS.notFound.lines).toEqual([...SYSTEM_COPY.notFound.titleLines]);
    expect(DEFAULT_ERRORS.notFound.links.map((l) => l.href)).toEqual(SYSTEM_COPY.notFound.links.map(([, h]) => h));
    expect(DEFAULT_ERRORS.serverError.lead).toBe(SYSTEM_COPY.error.lead);
  });
});

describe("theme fonts", () => {
  it("ships no @font-face for the default theme and only the chosen family otherwise", async () => {
    const { DEFAULT_THEME, themeCss } = await import("@/modules/site/theme");
    expect(themeCss(DEFAULT_THEME)).toBe("");
    const css = themeCss({ ...DEFAULT_THEME, fonts: { display: "fraunces", body: "inter" } });
    expect(css).toContain("font-family:Fraunces;");
    expect(css).toContain("/fonts/theme/");
    expect(css).not.toContain("Manrope");
    expect(css).toContain(`--f-display:"Fraunces","Fraunces Fallback"`);
  });
});

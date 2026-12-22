import { describe, expect, it } from "vitest";
import { cropStep, focusPosition, frameFor, framedSize } from "@/lib/image-frame";
import { parseTestimonial, requestSchema, TESTIMONIAL_FIELDS } from "@/modules/showcase/testimonial-fields";
import { EMPTY_STYLE, parseProps, schemaFromFields, sectionStyle, STYLE_KEY, type Field } from "@/modules/site/fields";
import { HERO_SPEED_FACTOR, homeFounder, homeHero } from "@/modules/site/sections/home.defs";
import { aboutFounder } from "@/modules/site/sections/about.defs";
import { testimonial } from "@/modules/site/sections/blocks.defs";
import { SECTION_DEFS } from "@/modules/site/sections/registry";
import { SECTION_SOURCES } from "@/modules/site/sections/sources";
import { ROUTE_SLUGS } from "@/modules/site/slugs";

const photo = { path: "shakilxvs/team/founder", alt: "Founder", width: 2000, height: 1000 };

describe("image crop and focus", () => {
  it("leaves an image without a crop or focus exactly as the layout had it", () => {
    expect(cropStep(photo)).toBeUndefined();
    expect(frameFor(photo, "c_fill,g_face,ar_4:5")).toBe("c_fill,g_face,ar_4:5");
    expect(framedSize(photo)).toEqual({ width: 2000, height: 1000 });
    expect(focusPosition(photo)).toBeUndefined();
  });

  it("keeps the cropped part, in source pixels", () => {
    const img = { ...photo, crop: { x: 0.25, y: 0.1, w: 0.5, h: 0.8 } };
    expect(cropStep(img)).toBe("c_crop,x_500,y_100,w_1000,h_800");
    expect(framedSize(img)).toEqual({ width: 1000, height: 800 });
  });

  it("cuts to a layout's shape around the focus point, inside the picture", () => {
    // 4:5 from a 2000×1000 picture: 800×1000, centred on the focus at 90% across (clamped to the edge).
    const img = { ...photo, focus: { x: 0.9, y: 0.5 } };
    expect(frameFor(img, "c_fill,g_face,ar_4:5")).toBe("c_crop,x_1200,y_0,w_800,h_1000");
    expect(focusPosition(img)).toBe("90% 50%");
    // Focus at the left edge: the frame starts at 0.
    expect(cropStep({ ...photo, focus: { x: 0, y: 0 } }, 1)).toBe("c_crop,x_0,y_0,w_1000,h_1000");
  });

  it("validates crop and focus on image fields, and old images without them still pass", () => {
    const fields: Field[] = [{ key: "img", label: "Image", kind: "image" }];
    const schema = schemaFromFields(fields);
    expect(schema.safeParse({ img: photo }).success).toBe(true);
    expect(schema.safeParse({ img: { ...photo, crop: { x: 0.1, y: 0.1, w: 0.5, h: 0.5 }, focus: { x: 0.3, y: 0.3 } } }).success).toBe(true);
    expect(schema.safeParse({ img: { ...photo, crop: { x: 0.8, y: 0, w: 0.5, h: 0.5 } } }).success).toBe(false);
    expect(schema.safeParse({ img: { ...photo, focus: { x: 2, y: 0 } } }).success).toBe(false);
  });
});

describe("section style (every section)", () => {
  const fields: Field[] = [{ key: "title", label: "Heading", kind: "text" }];

  it("keeps an untouched section's props exactly as they were", () => {
    const r = parseProps(fields, { title: "" }, { title: "Hi" });
    expect(r).toEqual({ ok: true, value: { title: "Hi" } });
    const empty = parseProps(fields, { title: "" }, { title: "Hi", [STYLE_KEY]: EMPTY_STYLE });
    expect(empty).toEqual({ ok: true, value: { title: "Hi" } });
  });

  it("keeps a set style and validates it", () => {
    const style = { ...EMPTY_STYLE, bg: "custom", bgColor: "#112233", space: "tight", anchor: "pricing" };
    const r = parseProps(fields, { title: "" }, { title: "Hi", [STYLE_KEY]: style });
    expect(r.ok && r.value).toEqual({ title: "Hi", [STYLE_KEY]: style });
    expect(r.ok && sectionStyle(r.value)).toMatchObject({ bg: "custom", bgColor: "#112233" });
    const bad = parseProps(fields, { title: "" }, { title: "Hi", [STYLE_KEY]: { ...EMPTY_STYLE, anchor: "two words", ink: "red" } });
    expect(bad.ok).toBe(false);
    expect(!bad.ok && bad.errors.map((e) => e.path).sort()).toEqual(["_style.anchor", "_style.ink"]);
  });

  it("fills a list field added later on items saved before it", () => {
    const list: Field[] = [
      {
        key: "items",
        label: "Items",
        kind: "list",
        fields: [
          { key: "title", label: "Title", kind: "text" },
          { key: "year", label: "Year", kind: "text" },
        ],
      },
    ];
    const r = parseProps(list, { items: [] }, { items: [{ title: "Old" }] });
    expect(r).toEqual({ ok: true, value: { items: [{ title: "Old", year: "" }] } });
  });
});

describe("every section, every field", () => {
  const words = /sample|placeholder|draft tag|“draft”|labelled slot/i;

  it("has no option or hint about sample content or draft marks", () => {
    for (const def of SECTION_DEFS) {
      const walk = (fs: readonly Field[]) => {
        for (const f of fs) {
          // What the owner reads (a stored key such as `sampleOnly` keeps its name: lossless).
          expect(`${f.label} ${f.hint ?? ""}`, `${def.type}.${f.key}`).not.toMatch(words);
          if (f.kind === "list") walk(f.fields);
        }
      };
      walk(def.fields);
      expect(def.description ?? "", def.type).not.toMatch(words);
      expect(def.fields.map((f) => f.key), def.type).not.toContain("showDraftTag");
    }
  });

  it("validates every section's own defaults", () => {
    for (const def of SECTION_DEFS) {
      const r = parseProps(def.fields, def.defaults, {});
      expect(r.ok, `${def.type}: ${r.ok ? "" : JSON.stringify(r.errors)}`).toBe(true);
    }
  });

  it("links collection-driven sections to where their items are edited", () => {
    for (const [type, sources] of Object.entries(SECTION_SOURCES)) {
      expect(SECTION_DEFS.some((d) => d.type === type), type).toBe(true);
      for (const s of sources) expect(s.href).toMatch(/^\/admin\//);
    }
  });
});

describe("founder note", () => {
  it("uses the Team profile by default, with an override photo, name and role", () => {
    for (const def of [homeFounder, aboutFounder]) {
      expect(def.defaults).toMatchObject({ useProfile: true, photo: null, name: "", role: "" });
      expect(def.fields.map((f) => f.key)).toEqual(expect.arrayContaining(["useProfile", "photo", "name", "role"]));
    }
  });
});

describe("hero animation", () => {
  it("plays by default at the designed pace, with no pause button text", () => {
    expect(homeHero.defaults).toMatchObject({ animate: true, speed: "normal" });
    expect(HERO_SPEED_FACTOR.normal).toBe(1);
    expect(homeHero.fields.map((f) => f.key)).not.toContain("pauseLabel");
    expect(parseProps(homeHero.fields, homeHero.defaults, { animate: false, speed: "fast" }).ok).toBe(true);
    expect(parseProps(homeHero.fields, homeHero.defaults, { speed: "warp" }).ok).toBe(false);
  });
});

describe("testimonials", () => {
  it("shows one large testimonial by default, as before", () => {
    expect(testimonial.defaults).toMatchObject({ layout: "one", pick: "all", quote: "" });
  });

  it("validates what the owner adds", () => {
    expect(parseTestimonial({ name: "Rina", quote: "" }).ok).toBe(false);
    expect(parseTestimonial({ name: "", quote: "Great work." }).ok).toBe(false);
    const r = parseTestimonial({ name: "Rina", quote: "Great work.", rating: "5", sourceUrl: "https://example.com/r" });
    expect(r.ok && r.value).toMatchObject({ name: "Rina", rating: 5, photo: null });
    expect(parseTestimonial({ name: "Rina", quote: "Great work.", sourceUrl: "javascript:alert(1)" }).ok).toBe(false);
    expect(TESTIMONIAL_FIELDS.find((f) => f.key === "quote")?.hint).toMatch(/agreement/);
  });

  it("asks a client for permission and checks what they send", () => {
    const base = { name: "Rina", email: "rina@example.com", quote: "They shipped on time and kept us informed.", consent: "on" };
    expect(requestSchema.safeParse(base).success).toBe(true);
    expect(requestSchema.safeParse({ ...base, consent: "" }).success).toBe(false);
    expect(requestSchema.safeParse({ ...base, quote: "ok" }).success).toBe(false);
    expect(requestSchema.safeParse({ ...base, rating: "9" }).success).toBe(false);
  });

  it("keeps a custom page off the request link's path", () => {
    expect(ROUTE_SLUGS).toContain("testimonial");
  });
});

import { describe, expect, it } from "vitest";
import { z } from "zod";
import { withEntitySeo } from "@/lib/seo/entity-seo";
import { withSeo } from "@/modules/admin/seo-schema";
import { serviceSchema } from "@/modules/services/admin-schema";

const schema = withSeo(z.object({ name: z.string() }));
const image = { path: "v1/portfolio/media/share.png", alt: "Share card", width: 1200, height: 630 };

describe("entity SEO fields", () => {
  it("is null when every field is empty", () => {
    const r = schema.parse({ name: "A", seoTitle: "  ", seoDescription: "", seoImage: "" });
    expect(r).toEqual({ name: "A", seo: null });
    expect(schema.parse({ name: "A" }).seo).toBeNull();
  });

  it("keeps the values that are set", () => {
    const r = schema.parse({
      name: "A",
      seoTitle: " Custom title ",
      seoDescription: "Custom description.",
      seoImage: JSON.stringify(image),
      seoNoindex: "on",
    });
    expect(r.seo).toEqual({ title: "Custom title", description: "Custom description.", image, noindex: true });
  });

  it("counts noindex alone as a value", () => {
    expect(schema.parse({ name: "A", seoNoindex: "on" }).seo).toEqual({ title: "", description: "", image: null, noindex: true });
  });

  it("rejects a title over 70 or a description over 200 characters", () => {
    expect(schema.safeParse({ name: "A", seoTitle: "x".repeat(71) }).success).toBe(false);
    expect(schema.safeParse({ name: "A", seoTitle: "x".repeat(70) }).success).toBe(true);
    expect(schema.safeParse({ name: "A", seoDescription: "x".repeat(201) }).success).toBe(false);
    expect(schema.safeParse({ name: "A", seoImage: "{not json" }).success).toBe(false);
  });

  it("is part of the entity editor schemas", () => {
    const fields = { name: "Web", slug: "web", short: "", headline: "", lead: "" };
    const s = serviceSchema.parse({ ...fields, seoTitle: "Web apps" });
    expect(s.seo?.title).toBe("Web apps");
    expect("seoTitle" in s).toBe(false);
    expect(serviceSchema.parse(fields).seo).toBeNull();
  });
});

describe("withEntitySeo", () => {
  const base = { title: "Built-in", description: "Built-in description.", path: "/x" };

  it("falls back to the built-in values", () => {
    expect(withEntitySeo(null, base)).toEqual(base);
    expect(withEntitySeo({ title: "", description: "", image: null, noindex: false }, base)).toMatchObject(base);
  });

  it("uses the entity's own values and image", () => {
    const m = withEntitySeo({ title: "Own", description: "Own description.", image, noindex: true }, base);
    expect(m.title).toBe("Own");
    expect(m.description).toBe("Own description.");
    expect(m.noindex).toBe(true);
    expect(m.image).toContain(image.path);
  });
});

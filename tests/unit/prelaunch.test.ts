import { describe, expect, it } from "vitest";
import { LEGACY_REDIRECTS, legacyProjectTarget, REMOVED_FEATURE_REDIRECTS, RENAMED_CONCEPT_SLUGS, RENAMED_SLUG_REDIRECTS } from "@/lib/legacy-redirects";
import { PROJECTS } from "@/modules/projects/content";
import { PRODUCTION_ORIGIN, siteUrl } from "@/lib/site-url";
import { SYSTEM_COPY } from "@/lib/copy/system";
import { settingsSchema } from "@/modules/settings/admin-schema";
import { seedSettings } from "@/modules/settings/defaults";
import { placeholdersForcedOff } from "@/modules/settings/queries";

describe("site origin", () => {
  it("pins production to https://shakilxvs.com", () => {
    expect(siteUrl({ VERCEL_ENV: "production", VERCEL_URL: "shakilxvs-abc.vercel.app", BETTER_AUTH_URL: "https://www.shakilxvs.com" })).toBe(
      PRODUCTION_ORIGIN,
    );
    expect(PRODUCTION_ORIGIN).toBe("https://shakilxvs.com");
  });

  it("uses the deployment URL on previews and an explicit override anywhere", () => {
    expect(siteUrl({ VERCEL_ENV: "preview", VERCEL_URL: "x.vercel.app" })).toBe("https://x.vercel.app");
    expect(siteUrl({ VERCEL_ENV: "production", NEXT_PUBLIC_SITE_URL: "https://staging.example.com/" })).toBe("https://staging.example.com");
    expect(siteUrl({ PORT: "4000" })).toBe("http://localhost:4000");
  });
});

describe("legacy redirects", () => {
  it("are all 301s with unique sources", () => {
    expect(LEGACY_REDIRECTS.every((r) => r.statusCode === 301)).toBe(true);
    expect(new Set(LEGACY_REDIRECTS.map((r) => r.source)).size).toBe(LEGACY_REDIRECTS.length);
  });

  it("maps blog posts to insights and keeps paths that still exist", () => {
    const sources = LEGACY_REDIRECTS.map((r) => r.source);
    expect(LEGACY_REDIRECTS.find((r) => r.source === "/blog/:slug")?.destination).toBe("/insights/:slug");
    for (const kept of ["/", "/services", "/contact", "/log", "/log/:id", "/pay", "/portal"]) expect(sources).not.toContain(kept);
  });

  it("sends unpublished case studies to /work", () => {
    expect(legacyProjectTarget("loulou-undergarments-shopify-store", true)).toBe("/work/loulou-undergarments-shopify-store");
    expect(legacyProjectTarget("woocommerce-multi-product-site", false)).toBe("/work");
  });
});

describe("removed feature redirects", () => {
  it("send the old Tasks screens to the dashboards with a 301", () => {
    const to = (source: string) => REMOVED_FEATURE_REDIRECTS.find((r) => r.source === source);
    expect(REMOVED_FEATURE_REDIRECTS.every((r) => r.statusCode === 301)).toBe(true);
    for (const source of ["/admin/work", "/admin/work/:path*"]) expect(to(source)?.destination).toBe("/admin");
    for (const source of ["/hub/work", "/hub/work/:path*"]) expect(to(source)?.destination).toBe("/hub");
    const legacy = new Set(LEGACY_REDIRECTS.map((r) => r.source));
    expect(REMOVED_FEATURE_REDIRECTS.some((r) => legacy.has(r.source))).toBe(false);
  });
});

describe("renamed slug redirects", () => {
  it("send each old concept- case study (and its share image) to its plain slug with a 301", () => {
    const seeded = new Set(PROJECTS.map((p) => p.slug));
    expect(RENAMED_SLUG_REDIRECTS.every((r) => r.statusCode === 301)).toBe(true);
    for (const [from, to] of Object.entries(RENAMED_CONCEPT_SLUGS)) {
      expect(seeded.has(to)).toBe(true);
      expect(seeded.has(from)).toBe(false);
      expect(RENAMED_SLUG_REDIRECTS).toContainEqual({ source: `/work/${from}`, destination: `/work/${to}`, statusCode: 301 });
      expect(RENAMED_SLUG_REDIRECTS).toContainEqual({ source: `/work/${from}/:path*`, destination: `/work/${to}/:path*`, statusCode: 301 });
    }
    expect([...seeded].some((slug) => /concept/i.test(slug))).toBe(false);
  });
});

describe("placeholders", () => {
  it("are forced off in production", () => {
    expect(placeholdersForcedOff({ VERCEL_ENV: "production" })).toBe(true);
    expect(placeholdersForcedOff({ PLACEHOLDERS: "off" })).toBe(true);
    expect(placeholdersForcedOff({ VERCEL_ENV: "preview" })).toBe(false);
  });
});

describe("Worked with heading (D-022)", () => {
  it("is seeded from the copy module and must not be empty", () => {
    expect(seedSettings().clientLogosTitle).toBe(SYSTEM_COPY.clientStripTitle);
    const base = { showPlaceholders: "", replyWindow: "", contactEmail: "hey@example.com", socials: "[]", seoTitle: "", seoDescription: "", showClientLogos: "on" };
    expect(settingsSchema.safeParse({ ...base, clientLogosTitle: "  " }).success).toBe(false);
    expect(settingsSchema.safeParse({ ...base, clientLogosTitle: "Trusted by" }).data?.clientLogosTitle).toBe("Trusted by");
  });
});

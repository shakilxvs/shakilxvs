import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";
import { cld } from "@/lib/cloudinary-loader";
import { SAMPLE_ASSETS, SAMPLE_LOGOS, SAMPLE_PHOTOS, isSamplePath, samplePath } from "@/modules/media/samples";
import { deliveryUrl, ensureSampleAssets, sampleAssetsGate, uploadForm } from "@/modules/media/sample-upload";
import { signParams } from "@/modules/media/cloudinary";
import { CONCEPT_PROJECTS, isConcept } from "@/modules/projects/concepts";
import { PROJECTS } from "@/modules/projects/content";
import { PRACTICES } from "@/modules/services/content";
import { CLIENT_MARKS } from "@/modules/showcase/content";
import { markScale } from "@/modules/showcase/mark-scale";
import { homeWork } from "@/modules/site/sections/home.defs";
import { aboutHero, aboutRemote } from "@/modules/site/sections/about.defs";

vi.mock("server-only", () => ({}));
const { contentCacheScope } = await import("@/modules/content/source");

describe("concept projects", () => {
  it("covers each practice once, featured, honest and with a sample cover", () => {
    expect(CONCEPT_PROJECTS.map((p) => p.practice).sort()).toEqual(PRACTICES.map((p) => p.slug).sort());
    for (const p of CONCEPT_PROJECTS) {
      expect(isConcept(p)).toBe(true);
      expect(p.featured).toBe(true);
      expect(p.client).toBe("");
      expect(p.liveUrl).toBeNull();
      // Honest, but no public "concept" mark (owner, 2026-12-22): plain slug, studio-exploration copy.
      expect(p.slug).not.toMatch(/concept/i);
      expect(p.body[0]).toMatch(/^A studio exploration\./);
      const publicText = [p.title, p.summary, p.industry, ...p.body, ...p.stack, p.image.alt, ...p.tags.filter((t) => !isConcept({ tags: [t] }))];
      for (const text of publicText) expect(text).not.toMatch(/concept/i);
      expect(isSamplePath(p.image.path)).toBe(true);
      expect(p.image.alt.length).toBeGreaterThan(20);
      expect(p.body.join(" ")).not.toMatch(/\d+\s?%/); // no invented metrics
    }
  });

  it("are the only featured seed projects, and every client project stays in the archive", () => {
    expect(PROJECTS.filter((p) => p.featured)).toEqual(CONCEPT_PROJECTS);
    expect(PROJECTS.filter((p) => !isConcept(p))).toHaveLength(20);
    expect(homeWork.defaults.count).toBe(CONCEPT_PROJECTS.length);
  });

  it("reads the Concept tag in any case, and nothing else", () => {
    expect(isConcept({ tags: ["concept "] })).toBe(true);
    expect(isConcept({ tags: ["Conceptual art"] })).toBe(false);
    expect(isConcept({ tags: [] })).toBe(false);
  });
});

describe("sample assets", () => {
  it("has a repo SVG for every logo mark, sized as recorded", () => {
    expect(SAMPLE_LOGOS).toHaveLength(12);
    for (const l of SAMPLE_LOGOS) {
      const file = path.join(process.cwd(), (l.source as { file: string }).file);
      expect(existsSync(file)).toBe(true);
      const svg = readFileSync(file, "utf8");
      expect(svg).toContain(`width="${l.width}" height="${l.height}"`);
      expect(svg).toMatch(/^<svg [^>]*role="img"/);
      expect(svg).not.toMatch(/<script|href=/i);
    }
  });

  it("keeps everything under samples/ with valid, unique paths", () => {
    const ids = SAMPLE_ASSETS.map((a) => a.publicId);
    expect(new Set(ids).size).toBe(ids.length);
    for (const a of SAMPLE_ASSETS) {
      expect(a.publicId.startsWith("samples/")).toBe(true);
      expect(samplePath(a)).toMatch(/^v1\/samples\/[\w/-]+\.(webp|svg)$/);
      expect(a.alt.trim()).not.toBe("");
      if ("url" in a.source) expect(a.source.url).toContain(`w=${a.width}&h=${a.height}`);
    }
    expect(cld(samplePath(SAMPLE_PHOTOS.studio))).toBe("https://res.cloudinary.com/shakilxvs/image/upload/v1/samples/about/studio-table.webp");
  });

  it("seeds the wall with the sample marks, unlinked", () => {
    expect(CLIENT_MARKS.map((m) => m.name)).toEqual(SAMPLE_LOGOS.map((l) => l.name));
    expect(CLIENT_MARKS.every((m) => m.href === "" && isSamplePath(m.logo?.path))).toBe(true);
    expect(isSamplePath("v1776414006/portfolio/media/x.png")).toBe(false);
    expect(isSamplePath(null)).toBe(false);
  });

  it("gives the About slots sample photos by default", () => {
    expect(aboutHero.defaults.photo?.path).toBe(samplePath(SAMPLE_PHOTOS.studio));
    expect(aboutRemote.defaults.photo?.path).toBe(samplePath(SAMPLE_PHOTOS.remote));
  });

  it("balances marks of different widths within bounds", () => {
    expect(markScale(636, 320)).toBeGreaterThan(markScale(1196, 320));
    expect(markScale(10000, 10)).toBe(0.8);
    expect(markScale(10, 100)).toBe(1.25);
  });
});

describe("sample upload step", () => {
  it("runs on every deployed build with upload keys, with no flag to set", () => {
    const keys = { CLOUDINARY_API_KEY: "k", CLOUDINARY_API_SECRET: "s" };
    expect(sampleAssetsGate({ ...keys, VERCEL_ENV: "production" }).run).toBe(true);
    expect(sampleAssetsGate({ ...keys, VERCEL_ENV: "preview" }).run).toBe(true);
    expect(sampleAssetsGate({ ...keys }).run).toBe(false);
    expect(sampleAssetsGate({ VERCEL_ENV: "production" }).reason).toBe("no Cloudinary upload keys");
  });

  it("signs a no-overwrite upload with a fixed public id", () => {
    const a = SAMPLE_PHOTOS.studio;
    const form = uploadForm(a, "https://example.com/x.webp", "key", "secret", 1700000000);
    expect(form.get("public_id")).toBe(a.publicId);
    expect(form.get("overwrite")).toBe("false");
    expect(form.get("signature")).toBe(signParams({ overwrite: "false", public_id: a.publicId, timestamp: 1700000000 }, "secret"));
    expect(form.get("api_key")).toBe("key");
    expect([...form.keys()]).not.toContain("api_secret");
  });

  it("uploads only what is missing and reports failures", async () => {
    const [logo, photo, broken] = [SAMPLE_LOGOS[0], SAMPLE_PHOTOS.studio, SAMPLE_PHOTOS.remote];
    const posts: URLSearchParams[] = [];
    const fetch = vi.fn(async (url: string, init?: RequestInit) => {
      if (init?.method === "HEAD") return new Response(null, { status: url === deliveryUrl("demo", photo) ? 200 : 404 });
      const body = init?.body as URLSearchParams;
      posts.push(body);
      if (body.get("public_id") === broken.publicId) return Response.json({ error: { message: "Invalid image" } }, { status: 400 });
      return Response.json({ public_id: body.get("public_id") });
    });
    const report = await ensureSampleAssets({
      cloud: "demo",
      apiKey: "k",
      apiSecret: "s",
      assets: [logo, photo, broken],
      fetch: fetch as unknown as typeof globalThis.fetch,
      read: async () => Buffer.from("<svg/>"),
    });
    expect(report).toEqual({ present: 1, uploaded: [logo.publicId], failed: [{ publicId: broken.publicId, reason: "HTTP 400: Invalid image" }] });
    expect(posts[0].get("file")).toBe(`data:image/svg+xml;base64,${Buffer.from("<svg/>").toString("base64")}`);
    expect(posts[1].get("file")).toBe((broken.source as { url: string }).url);
  });
});

describe("content cache scope", () => {
  it("is per deployment on Vercel", () => {
    expect(contentCacheScope({ VERCEL_DEPLOYMENT_ID: "dpl_1", VERCEL_GIT_COMMIT_SHA: "abc" })).toBe("dpl_1");
    expect(contentCacheScope({ VERCEL_GIT_COMMIT_SHA: "abc" })).toBe("abc");
    expect(contentCacheScope({})).toBe("local");
  });
});

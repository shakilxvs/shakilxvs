import { readFileSync } from "node:fs";
import path from "node:path";
import { eq } from "drizzle-orm";
import { isValidElement, type ReactNode } from "react";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { createPgliteDb, type Db } from "@/lib/db/client";
import { migratePglite } from "@/lib/db/migrate";
import { logPosts, media, siteSettings } from "@/lib/db/schema";
import { products } from "@/modules/shop/schema";

// The shop shows up publicly only when it is on AND has a product to list; the assistant index
// links team profiles and the shop host only while the shop is visible; LogBook alt texts use the
// lowercase brand. Real Postgres (in-memory PGlite); only Next's cache APIs are stubbed.
vi.hoisted(() => {
  process.env.CONTENT_SOURCE = "db";
  process.env.ADMIN_EMAILS = "owner@example.com";
});
vi.mock("next/cache", () => ({
  updateTag: () => {},
  revalidateTag: () => {},
  revalidatePath: () => {},
  unstable_cache: (fn: () => unknown) => fn,
}));

const { setDb } = await import("@/lib/db");
const { seedContent } = await import("@/modules/content/seed");
const { getShopVisible } = await import("@/modules/shop/queries");
const { SiteFooter } = await import("@/components/site/site-footer");
const { default: sitemap } = await import("@/app/sitemap");
const { GET: llms } = await import("@/app/llms.txt/route");
const { collectDocs } = await import("@/modules/assistant/docs");

const SHOP_HOST = "https://shop.example.test";
let db: Db;
let client: PGlite;

async function settings(s: { shopEnabled?: boolean; showPlaceholders?: boolean }) {
  await db.update(siteSettings).set(s).where(eq(siteSettings.id, 1));
}
/** Labelled samples become real products (and back) for the "has products" cases. */
async function realProducts(on: boolean) {
  await db.update(products).set({ sample: !on }).where(eq(products.slug, "sample-studio-tee"));
}
function hrefs(node: ReactNode): string[] {
  if (Array.isArray(node)) return node.flatMap(hrefs);
  if (!isValidElement(node)) return [];
  const props = node.props as { href?: unknown; children?: ReactNode };
  return [...(typeof props.href === "string" ? [props.href] : []), ...hrefs(props.children)];
}
const isShop = (u: string) => /\/shop(\/|$)/.test(u) || u.startsWith(SHOP_HOST);

beforeAll(async () => {
  const pg = createPgliteDb();
  await migratePglite(pg.client);
  db = pg.db;
  client = pg.client;
  setDb(db);
  // Sample products, people (incl. the founder), services: as a fresh deploy has them.
  await seedContent(db);
});

beforeEach(async () => {
  process.env.NEXT_PUBLIC_SHOP_URL = SHOP_HOST;
  await settings({ shopEnabled: false, showPlaceholders: false });
  await realProducts(false);
});
afterEach(() => {
  delete process.env.NEXT_PUBLIC_SHOP_URL;
});

describe("getShopVisible", () => {
  it("is false while the shop is switched off, even with products", async () => {
    await realProducts(true);
    expect(await getShopVisible()).toBe(false);
  });

  it("is false when switched on with no product to list (samples hidden)", async () => {
    await settings({ shopEnabled: true });
    expect(await getShopVisible()).toBe(false);
  });

  it("is true when switched on with a published product", async () => {
    await settings({ shopEnabled: true });
    await realProducts(true);
    expect(await getShopVisible()).toBe(true);
  });

  it("counts labelled samples only while sample content is shown", async () => {
    await settings({ shopEnabled: true, showPlaceholders: true });
    expect(await getShopVisible()).toBe(true);
  });
});

describe("an empty shop never surfaces", () => {
  beforeEach(async () => {
    await settings({ shopEnabled: true });
  });

  it("no footer link, sitemap entry, llms.txt section or assistant doc", async () => {
    expect(hrefs(await SiteFooter()).filter(isShop)).toEqual([]);
    expect((await sitemap()).map((e) => e.url).filter(isShop)).toEqual([]);
    const text = await (await llms()).text();
    expect(text).not.toContain("## Shop");
    expect(text).not.toContain(SHOP_HOST);
    const docs = await collectDocs();
    expect(docs.map((d) => d.url).filter(isShop)).toEqual([]);
    expect(docs.some((d) => d.kind === "product" || d.id === "page:shop")).toBe(false);
  });

  it("samples shown: the footer links the shop, but crawlers only ever see real products", async () => {
    await settings({ showPlaceholders: true });
    expect(hrefs(await SiteFooter()).filter(isShop)).toEqual([SHOP_HOST]);
    expect((await sitemap()).map((e) => e.url).filter(isShop)).toEqual([]);
    expect(await (await llms()).text()).not.toContain("## Shop");
    expect((await collectDocs()).map((d) => d.url).filter(isShop)).toEqual([]);
  });

  it("everything links it once a product is published, on the shop host", async () => {
    await realProducts(true);
    expect(hrefs(await SiteFooter()).filter(isShop)).toEqual([SHOP_HOST]);
    expect((await sitemap()).map((e) => e.url)).toEqual(expect.arrayContaining([SHOP_HOST, `${SHOP_HOST}/sample-studio-tee`]));
    expect(await (await llms()).text()).toContain("## Shop");
    const urls = (await collectDocs()).map((d) => d.url);
    expect(urls).toEqual(expect.arrayContaining([SHOP_HOST, `${SHOP_HOST}/sample-studio-tee`]));
  });
});

describe("assistant index", () => {
  it("includes every public team profile, the founder's first", async () => {
    const docs = await collectDocs();
    const people = docs.filter((d) => d.kind === "person");
    expect(people.map((d) => d.url)).toContain("/team/shakil");
    expect(people.find((d) => d.url === "/team/shakil")).toMatchObject({ title: "Shakil Ahmed" });
    const sitemapUrls = (await sitemap()).map((e) => e.url);
    for (const p of people) expect(sitemapUrls.some((u) => u.endsWith(p.url))).toBe(true);
  });
});

describe("drizzle/0022_directive_small.sql", () => {
  const SQL = readFileSync(path.join(process.cwd(), "drizzle/0022_directive_small.sql"), "utf8").split("--> statement-breakpoint");
  const run = async () => {
    for (const stmt of SQL) if (stmt.trim()) await client.exec(stmt);
  };
  const OLD = "A portrait by Shakil Ahmed (ShakilXVS), in soft light.";
  const NEW = "A portrait by Shakil Ahmed (shakilxvs), in soft light.";

  it("lowercases the brand in LogBook alt texts and the media library, idempotently", async () => {
    const img = { path: "v1/log/x.jpg", width: 10, height: 10, alt: OLD };
    await db.insert(logPosts).values([
      { slug: "casing-a", type: "photo", title: "Afternoon", caption: "By ShakilXVS.", media: img, status: "published" },
      { slug: "casing-b", type: "photo", title: "Keep", caption: "shakilxvs and ShakilXvs stay as they are.", media: { ...img, alt: "Untouched" } },
    ]);
    await db.insert(media).values({ path: "v1/log/x.jpg", url: "https://res.cloudinary.com/x/v1/log/x.jpg", alt: OLD });
    await run();
    await run();
    const [a] = await db.select().from(logPosts).where(eq(logPosts.slug, "casing-a"));
    const [b] = await db.select().from(logPosts).where(eq(logPosts.slug, "casing-b"));
    expect(a!.media).toEqual({ ...img, alt: NEW });
    expect(a!.caption).toBe("By shakilxvs.");
    expect(b!.media?.alt).toBe("Untouched");
    expect(b!.caption).toBe("shakilxvs and ShakilXvs stay as they are.");
    const [m] = await db.select().from(media).where(eq(media.path, "v1/log/x.jpg"));
    expect(m!.alt).toBe(NEW);
  });
});

describe("brand casing in seed content", () => {
  it("has no 'ShakilXVS' in the LogBook seed", () => {
    const src = readFileSync(path.join(process.cwd(), "src/modules/log/content.ts"), "utf8");
    expect(src).not.toMatch(/ShakilXVS/);
  });
});

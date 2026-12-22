import { expect, test, type Page } from "@playwright/test";

// The owner's rule (2026-12-22): public pages carry no sample, placeholder or concept mark. The
// `sample` flag is admin-only (badge, Replace, "Remove all samples"). This crawls every public page
// reachable from the sitemap and the site's own links, sample items included (samples are on in
// this database), and reads what a visitor or a crawler can: text (hidden text too), alt, title and
// aria labels, meta tags, JSON-LD, internal link paths, the sitemap and /llms.txt.
// Asset URLs (image src, Cloudinary paths) are not text and are not checked.

// Also made-up example.com / example-*.com addresses (mock browser bars used to show them).
const MARK = /sample|placeholder|concept|\bexample(-[a-z]+)?\.(com|org|net)\b/i;
const PRIVATE = /^\/(admin|api|hub|portal|account|projects|pay|sign-in|join|forgot-password|reset-password|two-factor)(\/|$)|^\/_next\//;
const MAX_PAGES = 400;

type Found = { where: string; text: string };

/** Everything readable on the loaded page, plus its same-origin links. */
async function readPage(page: Page): Promise<{ found: Found[]; links: string[] }> {
  return page.evaluate((markSource) => {
    const mark = new RegExp(markSource, "i");
    const found: { where: string; text: string }[] = [];
    const isUrlish = (v: string) => /^(https?:)?\/\//.test(v) || v.startsWith("/");
    const check = (where: string, text: string | null | undefined) => {
      if (!text || !mark.test(text)) return;
      const i = text.search(mark);
      found.push({ where, text: text.slice(Math.max(0, i - 60), i + 60).replace(/\s+/g, " ").trim() });
    };

    check("title", document.title);
    const body = document.body.cloneNode(true) as HTMLElement;
    body.querySelectorAll("script, style, noscript, template").forEach((n) => n.remove());
    check("text", body.textContent);

    for (const attr of ["alt", "title", "aria-label", "aria-description", "aria-roledescription", "aria-valuetext"]) {
      document.querySelectorAll(`[${attr}]`).forEach((el) => check(`@${attr} on <${el.tagName.toLowerCase()}>`, el.getAttribute(attr)));
    }
    document.querySelectorAll("meta[content]").forEach((m) => {
      const v = m.getAttribute("content") ?? "";
      if (!isUrlish(v)) check(`meta ${m.getAttribute("name") ?? m.getAttribute("property")}`, v);
    });

    const walk = (v: unknown): void => {
      if (typeof v === "string") {
        if (!isUrlish(v)) check("json-ld", v);
      } else if (Array.isArray(v)) v.forEach(walk);
      else if (v && typeof v === "object") Object.values(v).forEach(walk);
    };
    document.querySelectorAll('script[type="application/ld+json"]').forEach((s) => walk(JSON.parse(s.textContent || "null")));

    const links = [...document.querySelectorAll<HTMLAnchorElement>("a[href]")]
      .map((a) => new URL(a.href, location.href))
      .filter((u) => u.origin === location.origin)
      .map((u) => u.pathname);
    links.forEach((p) => check("link path", p));
    return { found, links };
  }, MARK.source);
}

// @fresh: runs before any admin spec writes (playwright.config.ts), so the crawl sees only the seed.
test("no public page, link, sitemap or llms.txt says sample, placeholder, concept or example.com", { tag: "@fresh" }, async ({ request, browser, baseURL }) => {
  test.setTimeout(600_000);

  const sitemap = await (await request.get("/sitemap.xml")).text();
  expect(sitemap.match(MARK)?.[0], "sitemap.xml").toBeUndefined();
  const llms = await (await request.get("/llms.txt")).text();
  expect(llms.match(MARK)?.[0], "llms.txt").toBeUndefined();

  // Sitemap URLs carry the production host; their paths are served here.
  const seeds = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => new URL(m[1]).pathname);
  const queue = [...new Set(["/", "/this-page-does-not-exist", "/payment", "/shop", ...seeds])];
  const seen = new Set<string>(queue);
  const problems: string[] = [];

  // A few tabs at once keeps the crawl quick; each tab takes the next path off the queue.
  const context = await browser.newContext({ baseURL });
  const worker = async () => {
    const tab = await context.newPage();
    for (let path = queue.shift(); path !== undefined; path = queue.shift()) {
      const res = await tab.goto(path, { waitUntil: "domcontentloaded" });
      const { found, links } = await readPage(tab);
      for (const f of found) problems.push(`${path} [${f.where}] …${f.text}…`);
      if (!res || res.status() >= 400) continue; // read the 404 page, but don't crawl from it
      for (const link of links) {
        const clean = link.replace(/\/$/, "") || "/";
        if (PRIVATE.test(clean) || seen.has(clean) || seen.size >= MAX_PAGES) continue;
        seen.add(clean);
        queue.push(clean);
      }
    }
    await tab.close();
  };
  await Promise.all(Array.from({ length: 4 }, worker));
  await context.close();

  expect(seen.size, "pages crawled").toBeGreaterThan(40);
  expect(problems, `pages crawled: ${seen.size}`).toEqual([]);
});

import { expect, test } from "@playwright/test";
import { clippedText } from "./support/clip";

/**
 * Two crawls of every page in the sitemap, at a phone and a desktop width.
 *
 * Clipped text: an element that hides its overflow must not be cutting off text (support/clip.ts,
 * shared with the owner-console crawl in screens.admin.spec.ts).
 *
 * Section edges: a heading, or the footer logo, sits at least 24px from a visible section border
 * (a border, or a change of background from the band before or after), so nothing hugs a divider.
 */
const EXTRA = ["/careers/senior-full-stack-engineer/apply", "/this-page-does-not-exist", "/shop", "/shop/cart", "/shop/orders"];
const WIDTHS = [375, 1280];

async function sitemapPaths(baseURL: string): Promise<string[]> {
  const xml = await (await fetch(`${baseURL}/sitemap.xml`)).text();
  const paths = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => new URL(m[1]).pathname);
  return [...new Set([...paths, ...EXTRA])];
}

/** Headings and the footer logo closer than 24px to a visible section border, as messages. */
function edgesProbe(): string[] {
  const out: string[] = [];
  const vw = document.documentElement.clientWidth;
  const paint = (el: Element) => {
    const s = getComputedStyle(el);
    return `${s.backgroundColor}|${s.backgroundImage}`;
  };
  const isBand = (el: Element | null) => !!el && el.getBoundingClientRect().width >= vw * 0.9;
  const bands = [...document.querySelectorAll("main section, footer")].filter((el) => isBand(el) && el.getBoundingClientRect().height > 0);
  const apart = (a: Element, b: Element) => a !== b && !a.contains(b) && !b.contains(a);
  for (const b of bands) {
    const r = b.getBoundingClientRect();
    const s = getComputedStyle(b);
    const prev = bands.filter((o) => apart(o, b) && o.getBoundingClientRect().bottom <= r.top + 1).pop();
    const next = bands.find((o) => apart(o, b) && o.getBoundingClientRect().top >= r.bottom - 1);
    const painted = !(s.backgroundColor === "rgba(0, 0, 0, 0)" && s.backgroundImage === "none");
    const top = parseFloat(s.borderTopWidth) > 0 || (painted && !!prev && paint(prev) !== paint(b));
    const bottom = parseFloat(s.borderBottomWidth) > 0 || (painted && !!next && paint(next) !== paint(b));
    if (!top && !bottom) continue;
    const name = `${b.tagName.toLowerCase()}.${[...b.classList].slice(0, 2).join(".")}`;
    for (const m of b.querySelectorAll("h1, h2, h3, footer a[href='/'] svg")) {
      const inner = m.closest("main section, footer");
      if (inner !== b && isBand(inner)) continue; // belongs to a nested band
      // The logo's svg is aria-hidden inside its labelled link: check from the link outward.
      const from = m.tagName.toLowerCase() === "svg" ? m.closest("a") : m;
      if (!from || from.closest(".sr-only, [hidden], [aria-hidden='true']")) continue;
      if (!m.checkVisibility({ visibilityProperty: true, opacityProperty: true })) continue;
      const mr = m.getBoundingClientRect();
      if (mr.width <= 1 || mr.height <= 1) continue;
      const what = `${m.tagName.toLowerCase()} "${(m.textContent || from.getAttribute("aria-label") || "").trim().slice(0, 30).replace(/\s+/g, " ")}"`;
      if (top && mr.top - r.top < 24) out.push(`${what} ${Math.round(mr.top - r.top)}px below the top of ${name}`);
      if (bottom && r.bottom - mr.bottom < 24) out.push(`${what} ${Math.round(r.bottom - mr.bottom)}px above the bottom of ${name}`);
    }
  }
  return out;
}

test.describe("clipped text and section edges", () => {
  test.use({ reducedMotion: "reduce" });

  for (const width of WIDTHS) {
    test(`no clipped text or crowded section edges at ${width}px`, async ({ page, baseURL }) => {
      test.skip(test.info().project.name !== "desktop", "one run sets its own widths");
      test.setTimeout(240_000);
      await page.setViewportSize({ width, height: 900 });
      const found: string[] = [];
      const edges: string[] = [];
      for (const path of await sitemapPaths(baseURL!)) {
        // A page's client code can still be navigating when the next goto starts: retry once.
        const res = await page.goto(path, { waitUntil: "domcontentloaded" }).catch(() => page.goto(path, { waitUntil: "domcontentloaded" }));
        expect(res?.status(), path).toBeLessThan(path === "/this-page-does-not-exist" ? 500 : 400);
        await page.evaluate(() => document.fonts.ready);
        const hits = await page.evaluate(clippedText);
        for (const h of hits) found.push(`${path}: ${h}`);
        for (const h of await page.evaluate(edgesProbe)) edges.push(`${path}: ${h}`);
      }
      expect(found, "elements cutting off their own text").toEqual([]);
      expect(edges, "headings or the logo closer than 24px to a section border").toEqual([]);
    });
  }
});

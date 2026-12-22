import { expect, test } from "@playwright/test";

/**
 * No clipped text, on every page in the sitemap at a phone and a desktop width. An element that
 * hides its overflow (hidden or clip) must not be cutting off text: a filter row squeezed to a
 * 4px strip, a line mask that crops descenders, a numeral spilling out of a 30px badge. Scrollers
 * (overflow auto), line clamps and single-line ellipses cut on purpose and are allowed.
 */
const EXTRA = ["/careers/senior-full-stack-engineer/apply", "/this-page-does-not-exist", "/shop", "/shop/cart", "/shop/orders"];
const WIDTHS = [375, 1280];

async function sitemapPaths(baseURL: string): Promise<string[]> {
  const xml = await (await fetch(`${baseURL}/sitemap.xml`)).text();
  const paths = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => new URL(m[1]).pathname);
  return [...new Set([...paths, ...EXTRA])];
}

test.describe("clipped text", () => {
  test.use({ reducedMotion: "reduce" });

  for (const width of WIDTHS) {
    test(`no element clips its text at ${width}px`, async ({ page, baseURL }) => {
      test.skip(test.info().project.name !== "desktop", "one run sets its own widths");
      test.setTimeout(240_000);
      await page.setViewportSize({ width, height: 900 });
      const found: string[] = [];
      for (const path of await sitemapPaths(baseURL!)) {
        // A page's client code can still be navigating when the next goto starts: retry once.
        const res = await page.goto(path, { waitUntil: "domcontentloaded" }).catch(() => page.goto(path, { waitUntil: "domcontentloaded" }));
        expect(res?.status(), path).toBeLessThan(path === "/this-page-does-not-exist" ? 500 : 400);
        await page.evaluate(() => document.fonts.ready);
        const hits = await page.evaluate(() => {
          const out: string[] = [];
          for (const el of document.querySelectorAll<HTMLElement>("body *")) {
            const s = getComputedStyle(el);
            const clipY = s.overflowY === "hidden" || s.overflowY === "clip";
            const clipX = s.overflowX === "hidden" || s.overflowX === "clip";
            if (!clipY && !clipX) continue;
            if (el.closest(".sr-only, [aria-hidden='true'], [hidden], template, dialog:not([open])")) continue;
            if (el.closest("input[name='website'], [data-honeypot]")) continue;
            if (s.display === "none" || s.visibility === "hidden" || s.textOverflow === "ellipsis") continue;
            if (s.webkitLineClamp && s.webkitLineClamp !== "none") continue;
            const r = el.getBoundingClientRect();
            if (r.width <= 1 || r.height <= 1) continue; // visually hidden pattern
            if (!(el.innerText || "").trim()) continue;
            const dy = el.scrollHeight - el.clientHeight;
            const dx = el.scrollWidth - el.clientWidth;
            if ((clipY && dy > 3) || (clipX && dx > 3)) {
              const cls = String(el.className).split(/\s+/).filter(Boolean).slice(0, 2).join(".");
              out.push(`${el.tagName.toLowerCase()}${cls ? "." + cls : ""} ${clipY && dy > 3 ? `h ${el.clientHeight}<${el.scrollHeight}` : `w ${el.clientWidth}<${el.scrollWidth}`} "${(el.innerText || "").trim().slice(0, 30).replace(/\s+/g, " ")}"`);
            }
          }
          return out;
        });
        for (const h of hits) found.push(`${path}: ${h}`);
      }
      expect(found, "elements cutting off their own text").toEqual([]);
    });
  }
});

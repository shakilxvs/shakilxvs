import { expect, test, type Page } from "@playwright/test";

/**
 * Layout checks for the key public pages at every width the design is built for, in light and
 * dark, with reduced motion (so every section is shown at once). Nothing may stick out sideways,
 * no heading may be clipped, and the drawings must keep their size. A screenshot of each page at
 * a phone and a desktop width is attached to the report.
 */
const PAGES = [
  "/",
  "/services",
  "/services/product-engineering",
  "/work",
  "/work/waypoint-dentistry-website",
  "/about",
  "/team",
  "/careers",
  "/insights",
  "/insights/cms-vs-custom-vibe-coding",
  "/log",
  "/contact",
  "/pay",
  "/privacy",
  // The shop lays out cleanly open or closed (the shop spec switches it on and off).
  "/shop",
  "/shop/cart",
  "/shop/orders",
  "/this-page-does-not-exist",
];
const WIDTHS = [360, 390, 768, 1024, 1440, 1920];
const SHOT_WIDTHS = new Set([390, 1440]);

type Problem = string;

/** Elements that reach past the right edge without a scroller or a clip above them. */
async function problems(page: Page): Promise<Problem[]> {
  return page.evaluate(() => {
    const out: string[] = [];
    const vw = document.documentElement.clientWidth;
    if (document.documentElement.scrollWidth > vw + 1) out.push(`page scrolls sideways (${document.documentElement.scrollWidth} > ${vw})`);
    const label = (el: Element) => {
      const cls = typeof el.className === "string" ? el.className.trim().split(/\s+/).slice(0, 2).join(".") : "";
      return `${el.tagName.toLowerCase()}${cls ? "." + cls : ""} "${(el.textContent ?? "").trim().slice(0, 30)}"`;
    };
    const clipped = (el: Element) => {
      for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
        const o = getComputedStyle(p).overflowX;
        if (o !== "visible") return true;
      }
      return false;
    };
    for (const el of document.querySelectorAll("main *, footer *, header *")) {
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) continue;
      const st = getComputedStyle(el);
      if (st.visibility === "hidden" || st.position === "fixed") continue;
      // Wholly off screen on purpose (a honeypot field, a skip link at rest): not a layout bug.
      if (r.right <= 0 || r.left >= vw) continue;
      if ((r.right > vw + 1 || r.left < -1) && !clipped(el)) out.push(`sticks out: ${label(el)} (${Math.round(r.left)}..${Math.round(r.right)} of ${vw})`);
    }
    for (const h of document.querySelectorAll("main h1, main h2, main h3")) {
      const el = h as HTMLElement;
      if (el.offsetParent === null) continue;
      if (el.scrollWidth > el.clientWidth + 2) out.push(`heading clipped: ${label(el)} (${el.scrollWidth} > ${el.clientWidth})`);
    }
    // The floating header bar is always wholly on screen, inside the page margins.
    const bar = document.querySelector("[data-site-header] > div > div");
    if (bar) {
      const r = bar.getBoundingClientRect();
      if (r.top < 0 || r.left < 0 || r.right > vw || r.bottom > window.innerHeight) out.push(`header bar off screen (${Math.round(r.left)},${Math.round(r.top)} ${Math.round(r.width)}x${Math.round(r.height)})`);
      for (const c of bar.querySelectorAll("a, button")) {
        const b = c.getBoundingClientRect();
        if (b.width && (b.top < r.top - 1 || b.bottom > r.bottom + 1)) out.push(`header control clipped: ${label(c)}`);
      }
    }
    // Filter chips stay on one row (they scroll sideways when there are too many).
    for (const row of document.querySelectorAll("main [role=group]")) {
      const tops = new Set(Array.from(row.children).map((c) => Math.round((c as HTMLElement).offsetTop)));
      if (row.children.length > 1 && tops.size > 1 && getComputedStyle(row).display === "flex" && getComputedStyle(row).flexWrap === "nowrap") out.push(`filter row wraps: ${label(row)}`);
    }
    for (const svg of document.querySelectorAll("main svg[viewBox]")) {
      const r = svg.getBoundingClientRect();
      if (getComputedStyle(svg).display === "none" || r.width === 0) continue;
      const [, , w, h] = (svg.getAttribute("viewBox") ?? "").split(/\s+/).map(Number);
      if (!w || !h || r.width < 40) continue;
      const ratio = r.width / r.height;
      if (Math.abs(ratio - w / h) > 0.08 * (w / h)) out.push(`drawing squashed: ${label(svg)} (${(w / h).toFixed(2)} vs ${ratio.toFixed(2)})`);
    }
    return out.slice(0, 12);
  });
}

for (const path of PAGES) {
  for (const scheme of ["light", "dark"] as const) {
    test(`${path} lays out cleanly at every width in ${scheme}`, async ({ page, isMobile }, info) => {
      test.skip(isMobile, "widths are set by hand on the desktop project");
      test.slow();
      await page.emulateMedia({ colorScheme: scheme, reducedMotion: "reduce" });
      await page.setViewportSize({ width: WIDTHS[0], height: 900 });
      const missing = path === "/this-page-does-not-exist";
      const res = await page.goto(path);
      expect(res?.status()).toBe(missing ? 404 : 200);
      if (!missing) await expect(page.locator("html")).toHaveAttribute("data-theme", scheme);
      const found: string[] = [];
      for (const width of WIDTHS) {
        await page.setViewportSize({ width, height: 900 });
        await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
        for (const p of await problems(page)) found.push(`${width}px: ${p}`);
        if (SHOT_WIDTHS.has(width)) {
          await info.attach(`${path.replace(/\W+/g, "_") || "home"}-${width}-${scheme}.png`, {
            body: await page.screenshot({ fullPage: true, animations: "disabled" }),
            contentType: "image/png",
          });
        }
      }
      // Scrolled: the header stays on screen, wholly visible.
      await page.evaluate(() => window.scrollTo(0, 900));
      await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
      const bar = await page.evaluate(() => {
        const b = document.querySelector("[data-site-header] > div > div")?.getBoundingClientRect();
        return b ? { top: b.top, bottom: b.bottom } : null;
      });
      if (bar && (bar.top < 0 || bar.bottom > 120)) found.push(`scrolled: header bar at ${bar.top}..${bar.bottom}`);
      expect(found).toEqual([]);
    });
  }
}

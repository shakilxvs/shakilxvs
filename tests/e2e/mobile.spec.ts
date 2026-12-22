import { expect, test, type Page } from "@playwright/test";

/**
 * Phone-width checks for the mobile QA pass (2026-12-22): the work card's browser frame,
 * sideways scroll, 44px tap targets, list bullets and per-page share cards.
 * Runs in the "phone" project only, at the three common phone widths.
 */
const WIDTHS = [375, 390, 414];

test.beforeEach(({}, testInfo) => {
  test.skip(testInfo.project.name !== "phone", "phone widths only");
});

async function noSidewaysScroll(page: Page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow, "no sideways scroll").toBeLessThanOrEqual(0);
}

/** The screenshot fills the frame under its bar: same width, starts at the bar, ends at the frame's edge. */
async function expectCardFillsFrame(page: Page) {
  const card = page.locator(".wk").first();
  await card.scrollIntoViewIfNeeded();
  const img = card.locator(".wki img");
  await expect(img).toBeVisible();
  const box = await card.evaluate((el) => {
    const r = (q: string) => el.querySelector(q)!.getBoundingClientRect();
    return { frame: r(".fr"), bar: r(".bar"), img: r(".wki img") };
  });
  expect(Math.abs(box.img.width - box.frame.width)).toBeLessThanOrEqual(1);
  expect(Math.abs(box.img.top - box.bar.bottom)).toBeLessThanOrEqual(1);
  expect(Math.abs(box.img.bottom - box.frame.bottom)).toBeLessThanOrEqual(1);
  // 3:2 cover, not squashed or stretched.
  expect(box.img.width / box.img.height).toBeCloseTo(3 / 2, 1);
}

for (const width of WIDTHS) {
  test.describe(`${width}px`, () => {
    test.use({ viewport: { width, height: 844 } });

    test("home Selected work: card image fills its frame and the row snaps", async ({ page }) => {
      await page.goto("/");
      await expectCardFillsFrame(page);
      const row = page.locator("ul.sw").first();
      await expect(row).toHaveCSS("scroll-snap-type", /x mandatory/);
      await expect(row.locator("> li").first()).toHaveCSS("scroll-snap-align", "start");
      // A project with a live site shows its host in the address bar. Concept projects have none:
      // their bar keeps a blank, hidden pill so every card's bar is the same height.
      const hosts = (await page.locator(".wk .bar .url").allTextContents()).filter((h) => h.trim());
      for (const h of hosts) expect(h).toMatch(/^[a-z0-9.-]+\.[a-z]{2,}$/);
      await noSidewaysScroll(page);
    });

    test("/work: card image fills its frame", async ({ page }) => {
      await page.goto("/work");
      await expectCardFillsFrame(page);
      await noSidewaysScroll(page);
    });

    test("a case study with a long one-word title stays on screen", async ({ page }) => {
      await page.goto("/work/foolproofdoctor");
      const h1 = page.getByRole("heading", { level: 1 });
      await expect(h1).toBeVisible();
      const right = await h1.evaluate((el) => {
        const r = document.createRange();
        r.selectNodeContents(el);
        return r.getBoundingClientRect().right;
      });
      expect(right).toBeLessThanOrEqual(width);
      await noSidewaysScroll(page);
    });
  });
}

test.describe("390px", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("footer links and the newsletter consent are at least 44px tall", async ({ page }) => {
    await page.goto("/terms");
    const footer = page.locator("footer");
    const sizes = await footer.locator("a[href], button, label:has(input[type=checkbox])").evaluateAll((els) =>
      els
        // Inline links inside a sentence are exempt (WCAG 2.5.8); the consent label around them is the target.
        .filter((el) => (el as HTMLElement).offsetParent !== null && !el.closest("label a, p a") && !(el.tagName === "A" && el.closest("label")))
        .map((el) => ({ text: (el.textContent ?? "").trim().slice(0, 30), h: el.getBoundingClientRect().height })),
    );
    expect(sizes.length).toBeGreaterThan(5);
    for (const s of sizes) expect(s.h, `"${s.text}" height`).toBeGreaterThanOrEqual(44);
  });

  test("terms list items show bullets", async ({ page }) => {
    await page.goto("/terms");
    const li = page.locator("main ul li").first();
    await expect(li).toBeVisible();
    await expect(li).toHaveCSS("list-style-type", "disc");
  });

  test("a case study shares its own card, not the site card", async ({ page }) => {
    await page.goto("/work/waypoint-dentistry-website");
    const og = await page.locator('meta[property="og:image"]').getAttribute("content");
    expect(og).toMatch(/\/work\/waypoint-dentistry-website\/opengraph-image/);
    // The tag is absolute on the site's own origin; fetch the same path from the test server.
    const { pathname, search } = new URL(og!);
    const res = await page.request.get(pathname + search);
    expect(res.status()).toBe(200);
    expect(res.headers()["content-type"]).toContain("image/png");
  });

  test("team profile back and social links are at least 44px tall", async ({ page }) => {
    await page.goto("/team/shakil");
    const heights = await page.locator("main a[href]").evaluateAll((els) =>
      els
        .filter((el) => /back|sl/.test(el.className) && (el as HTMLElement).offsetParent !== null)
        .map((el) => el.getBoundingClientRect().height),
    );
    expect(heights.length).toBeGreaterThan(0);
    for (const h of heights) expect(h).toBeGreaterThanOrEqual(44);
  });
});

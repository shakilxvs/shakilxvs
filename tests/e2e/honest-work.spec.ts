import { expect, test } from "@playwright/test";

// Strict audit: /work said every entry was "live for real clients" while most are studio builds,
// and contact, careers, services and payment had no visual.

test("/work says what it lists, and tags the studio's own builds, not client work", async ({ page }) => {
  await page.goto("/work");
  await expect(page.getByText("Client launches and studio builds.").first()).toBeVisible();
  await expect(page.getByText(/real clients/i)).toHaveCount(0);

  const studio = page.locator("a.wk[href='/work/homeware-storefront']").first();
  await expect(studio.locator(".tag.tq")).toHaveText("Studio build");
  const client = page.locator("a.wk[href='/work/waypoint-dentistry-website']").first();
  await expect(client).toBeAttached();
  await expect(client.locator(".tag.tq")).toHaveCount(0);
});

// @fresh: runs before the admin specs, which open and edit roles (playwright.config.ts).
test("sample roles are drafts: none is listed or takes applications; the real role does", { tag: "@fresh" }, async ({ page }) => {
  await page.goto("/careers");
  const samples = ["senior-full-stack-engineer", "mobile-engineer", "product-designer", "ai-engineer", "growth-marketer", "motion-designer"];
  for (const slug of samples) await expect(page.locator(`a[href^='/careers/${slug}']`)).toHaveCount(0);
  for (const slug of samples) expect((await page.goto(`/careers/${slug}/apply`))?.status(), slug).toBe(404);
  // The apply page renders per request, so it reads the database even where /careers was built from the seed.
  expect((await page.goto("/careers/social-media-marketing/apply"))?.status()).toBe(200);
  await expect(page.getByRole("form", { name: "Apply for Social Media & Marketing Associate" })).toBeVisible();
});

test("a case study without a client carries the Studio build tag; a client one does not", async ({ page }) => {
  await page.goto("/work/homeware-storefront");
  await expect(page.locator(".tag.tq")).toHaveText("Studio build");
  await page.goto("/work/waypoint-dentistry-website");
  await expect(page.locator(".tag.tq")).toHaveCount(0);
});

for (const path of ["/contact", "/careers", "/services", "/payment"]) {
  test(`${path} has a drawing beside its heading`, async ({ page }) => {
    await page.goto(path);
    const art = page.locator(".hart svg[data-art]");
    await expect(art).toHaveCount(1);
    await expect(art).toBeVisible();
    await expect(art).toHaveAttribute("aria-hidden", "true");
    // The drawing never pushes the page sideways.
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(1);
  });
}

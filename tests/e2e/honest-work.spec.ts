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

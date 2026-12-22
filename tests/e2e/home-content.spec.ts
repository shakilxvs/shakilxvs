import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

// Home content: no logo wall until the owner adds real logos, the six studio explorations, the About photos. Samples and
// concepts carry no public mark (both flags are admin-only); an exploration says it is studio
// work in its copy, and its slug is plain.
// Images point at Cloudinary (not reachable here), so these check the markup, labels and a11y.

const EXPLORATIONS = [
  "warehouse-operations-platform",
  "homeware-storefront",
  "support-inbox-triage",
  "courier-delivery-app",
  "coffee-roaster-brand",
  "lifecycle-growth-program",
];

test("home shows six studio explorations and no invented logo wall, with no sample or concept mark", async ({ page }) => {
  await page.goto("/");
  // The wall is off until the owner adds real client logos (0034); the sample brands never show.
  await expect(page.locator("#cl-h")).toHaveCount(0);
  await expect(page.getByRole("img", { name: "Kestrel & Vale" })).toHaveCount(0);

  const work = page.locator("section", { has: page.locator("#wk-h") });
  for (const slug of EXPLORATIONS) await expect(work.locator(`a[href='/work/${slug}']`)).not.toHaveCount(0);
  await expect(work.getByText(/concept/i)).toHaveCount(0);
  await expect(work.locator("a[href*='concept']")).toHaveCount(0);
  await expect(work.locator("a[href='/work/waypoint-dentistry-website']")).toHaveCount(0);

  const axe = await new AxeBuilder({ page }).include("#wk-h").analyze();
  expect(axe.violations).toEqual([]);
});

test("a studio exploration reads as studio work, with no client row, live link, results or concept mark", async ({ page }) => {
  await page.goto("/work/warehouse-operations-platform");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Warehouse operations platform");
  await expect(page.getByText(/concept/i)).toHaveCount(0);
  await expect(page.getByText(/^A studio exploration\./).first()).toBeVisible();
  await expect(page.locator("dt", { hasText: "Client" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: /Visit the live site/ })).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Results" })).toHaveCount(0);
});

test("client projects stay in the Work archive", async ({ page }) => {
  await page.goto("/work");
  await expect(page.locator("a[href='/work/waypoint-dentistry-website']").first()).toBeAttached();
  await expect(page.locator("a[href='/work/homeware-storefront']").first()).toBeAttached();
  await expect(page.locator("a[href*='concept']")).toHaveCount(0);
});

test("old concept- case-study URLs move to the plain slug with a 301", async ({ request }) => {
  const res = await request.get("/work/concept-homeware-storefront", { maxRedirects: 0 });
  expect(res.status()).toBe(301);
  expect(res.headers()["location"]).toMatch(/\/work\/homeware-storefront$/);
  const image = await request.get("/work/concept-homeware-storefront/opengraph-image", { maxRedirects: 0 });
  expect(image.status()).toBe(301);
  expect(image.headers()["location"]).toMatch(/\/work\/homeware-storefront\/opengraph-image$/);
  const page = await request.get("/work/concept-homeware-storefront");
  expect(page.status()).toBe(200);
});

test("About shows sample photos in place of the photo slots", async ({ page }) => {
  await page.goto("/about");
  await expect(page.getByRole("img", { name: /small team around a shared table/ })).toBeAttached();
  await expect(page.getByRole("img", { name: /video call with teammates/ })).toBeAttached();
  await expect(page.getByRole("img", { name: /Placeholder: (Studio|Team) photo/ })).toHaveCount(0);
});

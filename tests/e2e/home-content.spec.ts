import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

// Home content: the logo wall, the six concept projects, the About photos. Samples and concepts
// carry no public mark (the flag is admin-only); a concept says it is studio work in its copy.
// Images point at Cloudinary (not reachable here), so these check the markup, labels and a11y.

test("home shows the logo wall and six concept projects, with no sample or concept badge", async ({ page }) => {
  await page.goto("/");
  const wall = page.locator("section", { has: page.locator("#cl-h") });
  await expect(wall.getByText(/sample/i)).toHaveCount(0);
  await expect(wall.locator("li img")).toHaveCount(12);
  await expect(wall.getByRole("img", { name: "Kestrel & Vale" })).toBeAttached();

  const work = page.locator("section", { has: page.locator("#wk-h") });
  const cards = work.locator("a[href^='/work/concept-']");
  await expect(cards).toHaveCount(6);
  for (const card of await cards.all()) await expect(card.getByText("Concept", { exact: true })).toHaveCount(0);
  await expect(work.locator("a[href='/work/waypoint-dentistry-website']")).toHaveCount(0);

  const axe = await new AxeBuilder({ page }).include("#cl-h").analyze();
  expect(axe.violations).toEqual([]);
});

test("a concept case study reads as studio work, with no client, live link, results or badge", async ({ page }) => {
  await page.goto("/work/concept-warehouse-operations-platform");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Warehouse operations platform");
  await expect(page.getByText("Concept", { exact: true })).toHaveCount(0);
  await expect(page.getByText("Studio concept", { exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: /Visit the live site/ })).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Results" })).toHaveCount(0);
});

test("client projects stay in the Work archive", async ({ page }) => {
  await page.goto("/work");
  await expect(page.locator("a[href='/work/waypoint-dentistry-website']").first()).toBeAttached();
  await expect(page.locator("a[href^='/work/concept-']").first()).toBeAttached();
});

test("About shows sample photos in place of the photo slots", async ({ page }) => {
  await page.goto("/about");
  await expect(page.getByRole("img", { name: /small team around a shared table/ })).toBeAttached();
  await expect(page.getByRole("img", { name: /video call with teammates/ })).toBeAttached();
  await expect(page.getByRole("img", { name: /Placeholder: (Studio|Team) photo/ })).toHaveCount(0);
});

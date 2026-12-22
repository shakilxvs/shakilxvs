import { expect, test } from "@playwright/test";

// Sample team members are ordinary published people: listed and linked on Team and About like
// anyone else, with no public Sample mark (the flag shows in the admin only), and a profile page
// that search engines are told to skip.

const SAMPLES = ["Hannah Brooks", "Daniel Okafor", "Samuel Mensah", "Mei Lin Tan", "Marco Ferri"];

test("the team page lists and links the five sample members", async ({ page }) => {
  await page.goto("/team");
  const list = page.locator("#team-list");
  for (const name of SAMPLES) await expect(list.getByRole("heading", { name })).toBeVisible();
  await list.getByRole("link", { name: /Hannah Brooks/ }).click();
  await expect(page).toHaveURL(/\/team\/hannah-brooks$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveAccessibleName("Hannah Brooks");
  await expect(page.getByText(/sample/i)).toHaveCount(0);
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
});

test("about shows the team, and no [placeholder] text appears on the main pages", async ({ page }) => {
  await page.goto("/about");
  await expect(page.getByRole("heading", { name: "The team" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Daniel Okafor" })).toBeVisible();
  for (const path of ["/", "/about", "/team", "/careers", "/work"]) {
    await page.goto(path);
    // Labelled slots exist only on previews with the switch on; sample members never use brackets.
    for (const name of SAMPLES) expect(await page.locator("main").innerText()).not.toContain(`[${name}]`);
    expect(await page.locator("main").innerText()).not.toContain("Welcome, [name]");
  }
});

import { expect, test } from "@playwright/test";

// The dashboard says how many samples are live, and every list marks them the same way.
// Read-only: "Remove all samples" would change content other specs rely on.

test("dashboard counts samples on the live site", async ({ page }) => {
  await page.goto("/admin");
  await expect(page.getByTestId("samples-live")).toContainText(/\d+ samples? on the live site\./);
  await expect(page.getByRole("button", { name: "Remove all samples" })).toBeVisible();
});

test("team and careers lists mark samples with a Replace link", async ({ page }) => {
  await page.goto("/admin/people");
  const row = page.getByRole("row", { name: /Hannah Brooks/ });
  await expect(row.getByText("Sample", { exact: true })).toBeVisible();
  await expect(row.getByRole("link", { name: "Replace" })).toBeVisible();
  await page.goto("/admin/jobs");
  await expect(page.getByRole("link", { name: "Replace" }).first()).toBeVisible();
});

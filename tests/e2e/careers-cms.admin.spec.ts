import { expect, test } from "@playwright/test";

// The apply page's wording is in Texts (D-022). Runs in the "cms" project, after the other
// specs, because it changes a label they click; the text is put back at the end.

const APPLY = "/careers/social-media-marketing/apply";

async function setText(page: import("@playwright/test").Page, key: string, value: string) {
  await page.goto("/admin/strings");
  await page.getByRole("searchbox", { name: "Search texts" }).fill(key);
  await page.locator(`input[data-string-key="${key}"]`).fill(value);
  await page.getByRole("button", { name: /^Save 1 change$/ }).click();
  await expect(page.getByRole("button", { name: "Saved" })).toBeVisible();
}

test("apply page wording is edited in Texts", async ({ page, browser }) => {
  await setText(page, "apply.submit", "Send my application");
  await setText(page, "apply.next.title", "After you apply");

  const ctx = await browser.newContext();
  const visitor = await ctx.newPage();
  await expect(async () => {
    await visitor.goto(APPLY);
    await expect(visitor.getByRole("button", { name: "Send my application" })).toBeVisible({ timeout: 1000 });
  }).toPass({ timeout: 20_000 });
  await expect(visitor.getByRole("heading", { name: "After you apply" })).toBeVisible();
  await ctx.close();

  await setText(page, "apply.submit", "");
  await setText(page, "apply.next.title", "");
});

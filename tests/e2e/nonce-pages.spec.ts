import { expect, test } from "@playwright/test";

// Pages under the nonce CSP must render per request, or their scripts are blocked and forms
// fall back to a plain GET (the forgot-password bug of 2026-12-22).
for (const path of ["/sign-in", "/forgot-password", "/reset-password?token=x"]) {
  test(`${path} hydrates under the nonce CSP`, async ({ page }) => {
    const blocked: string[] = [];
    page.on("console", (m) => {
      if (m.type() === "error" && /Content Security Policy/.test(m.text())) blocked.push(m.text());
    });
    await page.goto(path);
    await page.waitForLoadState("networkidle");
    expect(blocked).toEqual([]);
  });
}

test("forgot-password submits through the app, not a GET fallback", async ({ page }) => {
  await page.goto("/forgot-password");
  await page.waitForLoadState("networkidle");
  await page.getByLabel("Email").fill("nobody@example.com");
  await page.getByRole("button", { name: "Email me a link" }).click();
  await page.waitForTimeout(1500);
  expect(page.url()).not.toContain("email=");
});

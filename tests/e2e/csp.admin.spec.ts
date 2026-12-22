import { expect, test } from "@playwright/test";

// Signed-in pages run under the nonce CSP (src/proxy.ts). Any violation there is either a
// blocked feature or console noise, so these pages must report none. The editors parse forms
// with zod, whose eval probe used to trip script-src (fixed in src/instrumentation-client.ts).
for (const path of ["/admin", "/admin/editor?panel=site", "/admin/editor?panel=theme", "/admin/forms/new", "/admin/services/new", "/admin/editor?panel=texts", "/hub"]) {
  test(`${path} has no CSP violations`, async ({ page }) => {
    await page.addInitScript(() => {
      const w = window as unknown as { __csp: string[] };
      w.__csp = [];
      document.addEventListener("securitypolicyviolation", (e) => w.__csp.push(`${e.violatedDirective} ${e.blockedURI} ${e.sourceFile}`));
    });
    await page.goto(path);
    await page.waitForLoadState("networkidle");
    expect(await page.evaluate(() => (window as unknown as { __csp: string[] }).__csp)).toEqual([]);
  });
}

// Public pages bring their own CSP, so links to them from nonce pages are full page loads.
test("the sign-in logo leaves with a full page load", async ({ page }) => {
  await page.context().clearCookies();
  await page.goto("/sign-in");
  await page.waitForLoadState("networkidle");
  await page.evaluate(() => ((window as unknown as { __marker: boolean }).__marker = true));
  await page.getByRole("link", { name: "shakilxvs home" }).click();
  await expect(page).toHaveURL(/\/$/);
  expect(await page.evaluate(() => (window as unknown as { __marker?: boolean }).__marker ?? false)).toBe(false);
});

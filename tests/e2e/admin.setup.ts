import { expect, test as setup } from "@playwright/test";
import { ADMIN_STATE, E2E_ADMIN, totp } from "./support/admin";

// Signs the seeded test admin in, enrols TOTP like a person with an authenticator app would,
// signs in again through the two-factor challenge, and saves the session for admin.spec.ts.
setup("admin signs in with password + TOTP", async ({ page, context }) => {
  // The test waits up to 30 s for a fresh TOTP step below, so the default 30 s budget is too tight.
  setup.setTimeout(90_000);
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/sign-in\?next=%2Fadmin/);
  await page.getByLabel("Email").fill(E2E_ADMIN.email);
  await page.getByLabel("Password").fill(E2E_ADMIN.password);
  await page.getByRole("button", { name: "Sign in" }).click();

  // No two-factor yet: admin access sends us to enrol.
  await expect(page).toHaveURL(/\/account\/two-factor/);
  await page.getByLabel("Confirm your password").fill(E2E_ADMIN.password);
  await page.getByRole("button", { name: "Continue" }).click();
  // The QR is drawn on the page as inline SVG (no image service sees the secret), next to the typed key.
  const qr = page.getByRole("img", { name: "QR code for your authenticator app" });
  await expect(qr).toBeVisible();
  expect(await qr.evaluate((el) => el.tagName.toLowerCase())).toBe("svg");
  expect((await qr.locator("path").getAttribute("d"))?.length).toBeGreaterThan(500);
  const secret = ((await page.locator("[data-setup-key]").textContent()) ?? "").replace(/\s/g, "");
  expect(secret).toMatch(/^[A-Z2-7]+=*$/);
  await expect(page.getByRole("link", { name: "open it in the app" })).toHaveAttribute("href", new RegExp(`^otpauth://totp/.*secret=${secret}`));
  await expect(page.getByRole("list", { name: "Backup codes" }).getByRole("listitem")).toHaveCount(10);
  await expect(page.getByRole("button", { name: "Copy key" })).toBeVisible();
  await page.getByLabel("6-digit code from the app").fill(totp(secret));
  await page.getByRole("button", { name: "Turn on two-factor" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText(/Good (morning|afternoon|evening)/);

  // Fresh sign-in now has to pass the TOTP challenge.
  await context.clearCookies();
  await page.goto("/sign-in?next=%2Fadmin");
  await page.getByLabel("Email").fill(E2E_ADMIN.email);
  await page.getByLabel("Password").fill(E2E_ADMIN.password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/two-factor/);
  // A new 30-second step avoids reusing the code from enrolment.
  const step = 30_000;
  const wait = step - (Date.now() % step) + 500;
  if (wait < step) await page.waitForTimeout(wait);
  await page.getByLabel("6-digit code").fill(totp(secret));
  await page.getByRole("button", { name: "Verify" }).click();
  await expect(page.getByRole("navigation", { name: "Owner console" })).toBeVisible();

  // With two-factor on, the account page offers a fresh set of backup codes (password again).
  await page.goto("/account/two-factor?next=%2Fadmin");
  await expect(page.getByRole("heading", { name: "Two-factor is on" })).toBeVisible();
  await page.getByRole("button", { name: "Make new backup codes" }).click();
  await page.getByLabel("Confirm your password").fill(E2E_ADMIN.password);
  await page.getByRole("button", { name: "Replace my backup codes" }).click();
  await expect(page.getByRole("list", { name: "Backup codes" }).getByRole("listitem")).toHaveCount(10);

  await context.storageState({ path: ADMIN_STATE });
});

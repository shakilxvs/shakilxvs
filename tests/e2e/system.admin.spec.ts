import { expect, test } from "@playwright/test";
import { E2E_ADMIN } from "./support/admin";

// Admin → System: health, integrations and sign-in security, with no setting's value on the page.

test("System shows health, integrations, owner accounts and sign-ins", async ({ page }) => {
  await page.goto("/admin");
  await page.getByRole("navigation", { name: "Owner console" }).getByRole("link", { name: "System" }).click();
  await expect(page).toHaveURL(/\/admin\/system$/);
  await expect(page.getByRole("heading", { level: 1, name: "System" })).toBeVisible();

  const status = page.getByRole("region", { name: "System status" });
  await expect(status.getByText("Connected")).toBeVisible();
  await expect(status.getByText("Up to date")).toBeVisible();
  await expect(status.getByText("PGlite (local)")).toBeVisible();

  // e2e runs with the local email sink and no Resend key.
  const integrations = page.getByRole("region", { name: "Integrations" });
  await expect(integrations.getByRole("row", { name: /Email \(Resend\).*Partly set up/ })).toBeVisible();
  await expect(integrations.getByRole("row", { name: /Assistant model.*Off/ })).toBeVisible();
  await expect(integrations.getByRole("row", { name: /Bot protection.*Off/ })).toBeVisible();

  const owners = page.getByRole("region", { name: "Owner accounts" });
  await expect(owners.getByRole("row", { name: new RegExp(`${E2E_ADMIN.email}.*On.*Full access`) })).toBeVisible();

  const signIns = page.getByRole("region", { name: "Recent sign-ins" });
  await expect(signIns.getByRole("row", { name: new RegExp(E2E_ADMIN.email) }).first()).toBeVisible();

  await expect(page.getByRole("region", { name: "Recent errors" })).toBeVisible();

  // Values never appear: the auth secret, the admin password.
  const text = (await page.locator("main").textContent()) ?? "";
  expect(text).not.toContain("e2e".repeat(12));
  expect(text).not.toContain(E2E_ADMIN.password);
});

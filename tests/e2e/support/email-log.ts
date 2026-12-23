import { expect, type Page } from "@playwright/test";
import { E2E_ADMIN } from "./admin";

/**
 * Admin → Email's log has a message from this template to the e2e admin's domain. Mail goes to
 * the local sink (EMAIL_SINK=1), which records it as sent; nothing leaves the machine.
 */
export async function alertLogged(page: Page, template: string) {
  const domain = E2E_ADMIN.email.split("@")[1];
  await expect(async () => {
    await page.goto(`/admin/email?template=${template}`);
    const row = page.getByRole("row").filter({ has: page.getByRole("cell", { name: template }) });
    await expect(row.filter({ hasText: `•••@${domain}` }).first()).toBeVisible({ timeout: 2000 });
  }).toPass({ timeout: 20_000 });
}

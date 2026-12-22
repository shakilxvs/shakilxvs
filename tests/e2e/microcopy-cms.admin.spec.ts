import { expect, test, type Browser } from "@playwright/test";
import { setText } from "./support/editor";

// Words that used to be in code, now in Texts (D-022): a careers role page heading, the /payment
// button and a contact form error. Runs in the "cms" project, after the other specs, because the
// texts are site-wide; each is put back at the end.

test.describe.configure({ mode: "serial" });

const anonymous = (browser: Browser) => browser.newContext({ storageState: { cookies: [], origins: [] } });

test("role page heading, payment button and a form error are edited in Texts", async ({ page, browser }) => {
  test.setTimeout(120_000);
  await setText(page, "careers.role.the_role", "About this role");
  await setText(page, "payment.reveal", "Load payment details");
  await setText(page, "contact.form.err.fields", "Some fields need a look.");

  const ctx = await anonymous(browser);
  const visitor = await ctx.newPage();
  await expect(async () => {
    await visitor.goto("/careers/senior-full-stack-engineer");
    await expect(visitor.getByRole("heading", { level: 2, name: "About this role" })).toBeVisible({ timeout: 1000 });
  }).toPass({ timeout: 20_000 });

  await expect(async () => {
    await visitor.goto("/payment");
    await expect(visitor.getByRole("button", { name: "Load payment details" })).toBeVisible({ timeout: 1000 });
  }).toPass({ timeout: 20_000 });

  await expect(async () => {
    await visitor.goto("/contact/project-support");
    await visitor.getByRole("button", { name: "Send support request" }).click();
    await expect(visitor.locator("#contact-err")).toHaveText("Some fields need a look.", { timeout: 1000 });
  }).toPass({ timeout: 20_000 });
  await ctx.close();

  await setText(page, "careers.role.the_role", "");
  await setText(page, "payment.reveal", "");
  await setText(page, "contact.form.err.fields", "");
});

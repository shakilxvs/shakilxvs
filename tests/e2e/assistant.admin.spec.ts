import { expect, test } from "@playwright/test";

// A visitor asks for a quote in the assistant (no model: fallback mode), sends a brief, and the
// owner finds it in the inbox and in the assistant log, then deletes the log.

const VISITOR = { name: "Nadia Assistant", email: "nadia.assistant.e2e@example.com" };

test.describe.configure({ mode: "serial" });

let ref = "";

test("a quote request in the assistant becomes an inquiry", async ({ browser }) => {
  const ctx = await browser.newContext(); // signed out
  const page = await ctx.newPage();
  await page.goto("/work");
  await page.getByRole("button", { name: "Ask shakilxvs" }).click();
  const dialog = page.getByRole("dialog", { name: "Ask shakilxvs" });
  await dialog.getByLabel("Message").fill("I'd like a quote for a clinic booking app");
  await dialog.getByRole("button", { name: "Send" }).click();

  const form = dialog.getByRole("form", { name: "Project brief" });
  await expect(form).toBeVisible();
  await expect(form.getByLabel("What do you need?")).toHaveValue("I'd like a quote for a clinic booking app");

  // Consent is required.
  await form.getByLabel("Name").fill(VISITOR.name);
  await form.getByLabel("Email").fill(VISITOR.email);
  await form.getByRole("button", { name: "Send brief" }).click();
  await expect(form.getByText("Please agree to the privacy notice.")).toBeVisible();

  await form.getByLabel(/I agree to the/).check();
  await form.getByRole("button", { name: "Send brief" }).click();
  const thanks = dialog.getByText(/Your brief is in \(reference [A-Z0-9-]+\)/);
  await expect(thanks).toBeVisible();
  ref = /reference ([A-Z0-9-]+)\)/.exec((await thanks.textContent()) ?? "")![1];
  await ctx.close();
});

test("the owner sees it in Inquiries with source Assistant", async ({ page }) => {
  await page.goto("/admin/inquiries");
  await page.getByRole("link", { name: VISITOR.name }).first().click();
  await expect(page.getByText(ref)).toBeVisible();
  await expect(page.locator("dd").filter({ hasText: /^Assistant$/ })).toBeVisible();
  await expect(page.getByText("I'd like a quote for a clinic booking app")).toBeVisible();
});

test("the assistant admin shows status, usage and the log, and deletes it", async ({ page }) => {
  await page.goto("/admin/assistant");
  await expect(page.getByRole("heading", { level: 1, name: "Assistant" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Assistant status" })).toContainText("search only");
  await expect(page.getByRole("region", { name: "Provider" })).toContainText("None (site search only)");

  const row = page.getByRole("row").filter({ hasText: "I'd like a quote for a clinic booking app" });
  await expect(row).toContainText(`Lead ${ref}`);
  await row.getByRole("link").click();
  await expect(page.getByRole("heading", { level: 1, name: "Conversation" })).toBeVisible();
  await expect(page.getByText("Assistant (site search)").first()).toBeVisible();

  page.once("dialog", (d) => d.accept());
  await page.getByRole("button", { name: "Delete conversation" }).click();
  await expect(page).toHaveURL(/\/admin\/assistant$/);
  await expect(page.getByRole("row").filter({ hasText: "I'd like a quote for a clinic booking app" })).toHaveCount(0);
});

// Saving changes a setting without switching the assistant off: public specs run in parallel,
// so the global on/off switch is covered by the route unit test (503 when off) instead.
test("settings save and persist", async ({ page }) => {
  await page.goto("/admin/assistant");
  const form = page.getByRole("form", { name: "Assistant settings" });
  await form.getByLabel("Daily cap (model answers)").fill("50");
  await form.getByLabel("Keep logs for (days)").fill("14");
  await form.getByRole("button", { name: "Save assistant settings" }).click();
  await expect(form.getByText("Assistant settings saved.")).toBeVisible();
  await page.reload();
  await expect(form.getByLabel("Daily cap (model answers)")).toHaveValue("50");
  await expect(form.getByLabel("Keep logs for (days)")).toHaveValue("14");
  await expect(form.getByLabel("Assistant on")).toBeChecked();
  await expect(page.getByRole("region", { name: "Assistant status" })).toContainText("/ 50");

  // Out-of-range values are refused with a field error.
  await form.getByLabel("Daily cap (model answers)").fill("5000");
  await form.getByRole("button", { name: "Save assistant settings" }).click();
  await expect(form.getByRole("alert")).toBeVisible();
});

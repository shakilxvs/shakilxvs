import { expect, test } from "@playwright/test";

// A member (the e2e admin also passes the team check) builds a portfolio in the hub, watches the
// live phone preview, publishes, and a signed-out visitor opens /u/<name>. Then the owner turns
// it off and back on from /admin/portfolios.

const NAME = "e2e-folio";

test.describe.configure({ mode: "serial" });

test("edit a portfolio, see it in the preview, and publish", async ({ page }) => {
  await page.goto("/hub/portfolio");
  await expect(page.getByRole("heading", { level: 1, name: "My portfolio" })).toBeVisible();

  const username = page.getByRole("textbox", { name: "Username" });
  await username.fill("admin");
  await expect(page.locator("#username-check")).toHaveText("That name is reserved. Try another.");
  await username.fill(NAME);
  await expect(page.locator("#username-check")).toHaveText(`${NAME}.shakilxvs.com is yours if you save.`);

  await page.getByRole("textbox", { name: "Name", exact: true }).fill("Ana Folio");
  await page.getByRole("textbox", { name: "Title", exact: true }).fill("Product designer");
  await page.getByRole("textbox", { name: /Short bio/ }).fill("I design calm interfaces for busy people.");

  await page.getByRole("button", { name: "Add link" }).click();
  await page.getByRole("textbox", { name: "Link title" }).last().fill("My Dribbble shots");
  await page.getByRole("textbox", { name: "Address for My Dribbble shots" }).fill("https://dribbble.com/anafolio");

  await page.getByRole("radiogroup", { name: "Contact by" }).getByRole("radio", { name: "Email" }).check();
  await page.getByRole("textbox", { name: "Email address" }).fill("ana.folio@example.com");

  // The live preview follows every keystroke.
  const preview = page.getByRole("complementary", { name: "Preview" });
  await expect(preview.getByRole("heading", { level: 1 })).toContainText("Ana");
  await expect(preview.getByRole("heading", { level: 1 })).toContainText("Folio");
  await expect(preview.getByText("I design calm interfaces for busy people.")).toBeVisible();
  await expect(preview.getByRole("link", { name: /My Dribbble shots/ })).toBeVisible();

  await expect(page.getByText("Unsaved changes")).toBeVisible();
  await page.getByRole("button", { name: "Publish" }).click();
  await expect(page.getByText("Published. Your page is live.")).toBeVisible();
  await expect(page.getByText("Unsaved changes")).toBeHidden();
  await expect(page.getByText("Live", { exact: true })).toBeVisible();
});

test("a visitor opens the public page and saves the contact", async ({ browser }) => {
  const ctx = await browser.newContext(); // signed out
  const page = await ctx.newPage();
  const res = await page.goto(`/u/${NAME}`);
  expect(res?.status()).toBe(200);
  await expect(page).toHaveTitle(/Ana Folio/);
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Ana");
  await expect(page.getByText("Product designer").first()).toBeVisible();
  await expect(page.getByRole("link", { name: /My Dribbble shots/ })).toHaveAttribute("href", "https://dribbble.com/anafolio");
  await expect(page.getByRole("link", { name: /Email/ }).first()).toHaveAttribute("href", "mailto:ana.folio@example.com");
  // No site header: just the small credit.
  await expect(page.getByRole("link", { name: /shakilxvs/ }).last()).toBeVisible();

  const card = await ctx.request.get(`/u/${NAME}/vcard`);
  expect(card.status()).toBe(200);
  expect(card.headers()["content-type"]).toContain("text/vcard");
  expect(await card.text()).toContain("FN:Ana Folio");

  expect((await ctx.request.get("/u/nobody-here")).status()).toBe(404);
  await ctx.close();
});

test("the owner turns a portfolio off and back on", async ({ page, browser }) => {
  await page.goto("/admin/portfolios");
  const row = page.getByRole("row").filter({ hasText: `${NAME}.shakilxvs.com` });
  await expect(row).toContainText("Ana Folio");
  await row.getByRole("textbox", { name: `Reason for turning off ${NAME}` }).fill("Testing moderation");
  await row.getByRole("button", { name: "Turn off" }).click();
  await expect(row).toContainText("Testing moderation");

  const visitor = await browser.newContext();
  await expect.poll(async () => (await visitor.request.get(`/u/${NAME}`)).status()).toBe(404);

  await row.getByRole("button", { name: "Turn back on" }).click();
  await expect(row.getByRole("button", { name: "Turn off" })).toBeVisible();
  await expect.poll(async () => (await visitor.request.get(`/u/${NAME}`)).status()).toBe(200);
  await visitor.close();
});

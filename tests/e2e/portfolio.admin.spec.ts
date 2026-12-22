import { expect, test, type Locator, type Page } from "@playwright/test";
import { subdomain } from "./support/portfolio";

// The owner (the e2e admin) starts with a live page made from the founder's team profile, at
// <handle>. They make it their own in the hub (live preview, sections), and visitors open it on
// /u/<name> and on its subdomain, served by the real Cloudflare Worker running locally on
// *.localhost. The studio turns it off and on; the owner unpublishes (branded 404) and publishes.

const NAME = "e2e-folio";
const OWNER = "shakil";

test.describe.configure({ mode: "serial" });

async function expectBranded404(page: Page) {
  await expect(page.getByRole("heading", { level: 1, name: "Nothing here yet" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Go to shakilxvs.com" })).toBeVisible();
}

test("the owner's page is live by default, on /u and on its subdomain", async ({ browser, page }) => {
  const visitor = await browser.newContext(); // signed out
  const v = await visitor.newPage();
  expect((await v.goto(subdomain(OWNER)))?.status()).toBe(200);
  await expect(v.getByRole("heading", { level: 1 })).toContainText("Shakil");
  await expect(v.getByRole("link", { name: /Studio website/ })).toHaveAttribute("href", "https://shakilxvs.com");
  expect((await visitor.request.get(`/u/${OWNER}`)).status()).toBe(200);
  await visitor.close();

  await page.goto("/hub/portfolio");
  await expect(page.getByText("Live", { exact: true })).toBeVisible();
  await expect(page.getByText(/Your page is live, made from your studio profile/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Unpublish" })).toBeVisible();
  await expect(page.getByText("Unsaved changes")).toBeHidden();
});

test("make it yours: edit, watch the preview, arrange sections, save", async ({ page }) => {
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

  // Sections: hide the social icons, move the links above the contact buttons.
  await expect(preview.getByRole("list", { name: "Elsewhere" })).toBeVisible();
  await page.getByRole("checkbox", { name: "Show social icons" }).uncheck();
  await expect(preview.getByRole("list", { name: "Elsewhere" })).toBeHidden();
  const move = page.getByRole("button", { name: "Move Links. Use the arrow keys." });
  await move.press("ArrowUp");
  await move.press("ArrowUp");
  await expect.poll(() => linksAboveContact(preview)).toBe(true);

  await expect(page.getByText("Unsaved changes")).toBeVisible();
  // The owner's page is already live, so saving keeps it live.
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByText("Saved. Your live page is updated.")).toBeVisible();
  await expect(page.getByText("Unsaved changes")).toBeHidden();
  await expect(page.getByText("Live", { exact: true })).toBeVisible();
});

/** True when the links list sits above the contact button in `scope`. */
async function linksAboveContact(scope: Locator) {
  const links = await scope.getByRole("list", { name: "Links" }).boundingBox();
  const contact = await scope.getByRole("link", { name: "Email me" }).boundingBox();
  return Boolean(links && contact && links.y < contact.y);
}

test("a visitor opens the page on /u and on its subdomain, and saves the contact", async ({ browser }) => {
  const ctx = await browser.newContext(); // signed out
  const page = await ctx.newPage();
  const res = await page.goto(`/u/${NAME}`);
  expect(res?.status()).toBe(200);
  await expect(page).toHaveTitle(/Ana Folio/);
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Ana");
  await expect(page.getByText("Product designer").first()).toBeVisible();
  await expect(page.getByRole("link", { name: /My Dribbble shots/ })).toHaveAttribute("href", "https://dribbble.com/anafolio");
  await expect(page.getByRole("link", { name: /Email/ }).first()).toHaveAttribute("href", "mailto:ana.folio@example.com");
  await expect(page.getByRole("list", { name: "Elsewhere" })).toHaveCount(0);
  expect(await linksAboveContact(page.locator("body"))).toBe(true);
  // No site header: just the small credit.
  await expect(page.getByRole("link", { name: /shakilxvs/ }).last()).toBeVisible();

  // The same page on its own subdomain, through the Worker.
  expect((await page.goto(subdomain(NAME)))?.status()).toBe(200);
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Ana");
  await expect(page.getByRole("link", { name: /My Dribbble shots/ })).toBeVisible();

  const card = await ctx.request.get(`/u/${NAME}/vcard`);
  expect(card.status()).toBe(200);
  expect(card.headers()["content-type"]).toContain("text/vcard");
  expect(await card.text()).toContain("FN:Ana Folio");

  // Unknown names: the branded 404, on both addresses.
  expect((await page.goto("/u/nobody-here"))?.status()).toBe(404);
  await expectBranded404(page);
  expect((await page.goto(subdomain("nobody-here")))?.status()).toBe(404);
  await expectBranded404(page);
  await expect(page.getByText("nobody-here.localhost isn't anyone's page right now.")).toBeVisible();

  // Reserved names are never a portfolio.
  expect((await page.goto(subdomain("admin")))?.status()).toBe(404);
  await expectBranded404(page);

  // The owner's default page gave way to the saved one.
  expect((await ctx.request.get(`/u/${OWNER}`)).status()).toBe(404);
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

test("unpublish: the subdomain shows the branded 404; publish brings the page back", async ({ page, browser }) => {
  await page.goto("/hub/portfolio");
  await page.getByRole("button", { name: "Unpublish" }).click();
  await expect(page.getByText("Unpublished. Your page is offline.")).toBeVisible();
  await expect(page.getByText("Draft", { exact: true })).toBeVisible();

  const visitor = await browser.newContext();
  const v = await visitor.newPage();
  await expect.poll(async () => (await v.goto(subdomain(NAME)))?.status()).toBe(404);
  await expectBranded404(v);
  await expect(v.getByText(`${NAME}.localhost isn't anyone's page right now.`)).toBeVisible();
  expect((await v.goto(`/u/${NAME}`))?.status()).toBe(404);
  await expectBranded404(v);

  await page.getByRole("button", { name: "Publish" }).click();
  await expect(page.getByText("Published. Your page is live.")).toBeVisible();
  await expect.poll(async () => (await v.goto(subdomain(NAME)))?.status()).toBe(200);
  await expect(v.getByRole("heading", { level: 1 })).toContainText("Ana");
  await visitor.close();
});

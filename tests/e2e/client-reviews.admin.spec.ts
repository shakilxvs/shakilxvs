import { expect, test, type Browser, type Page } from "@playwright/test";
import { autoConfirm } from "./support/confirm";

// Client reviews end to end on the local PGlite database, with email going to the local sink:
// the owner asks a client from their record → a reminder, then a new link (the old one stops) →
// the client opens the personal link and sends a review → it waits in Testimonials, linked to the
// client → the owner approves it → it is on the site. And from the portal: a signed-in client
// leaves private feedback, which can be kept but never published.

const anonymous = (browser: Browser) => browser.newContext({ storageState: { cookies: [], origins: [] } });

/** The email log has a message from this template (the sink records it as sent). */
async function logged(page: Page, template: string) {
  await expect(async () => {
    await page.goto(`/admin/email?template=${template}`);
    await expect(page.getByRole("cell", { name: template }).first()).toBeVisible({ timeout: 2000 });
  }).toPass({ timeout: 20_000 });
}

/** Nothing on the page is wider than the screen. */
const fits = (p: Page) => p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);

async function newClient(page: Page, name: string, company: string, email: string) {
  await page.goto("/admin/clients/new");
  await page.getByLabel("Name").fill(name);
  await page.getByLabel("Company").fill(company);
  await page.getByLabel("Billing email").fill(email);
  await page.getByRole("button", { name: "Create client" }).click();
  await expect(page).toHaveURL(/\/admin\/clients\/[0-9a-f-]{36}$/);
  return page.url();
}

test("request a review → reminder → new link → the client sends it → pending → approve → on the site", async ({ page, browser }) => {
  test.slow(); // a dozen saves, two email checks and a publish waited for on the home page
  const stamp = Date.now().toString(36);
  const name = `Rumana ${stamp}`;
  const company = `Rumana Clinic ${stamp}`;
  const quote = `Steady, clear and kind to our staff. The booking flow finally works (${stamp}).`;
  await autoConfirm(page);
  const clientUrl = await newClient(page, name, company, `rumana-${stamp}@example.com`);

  // 1. Ask: the in-app dialog confirms, the record shows the request and the link to copy.
  const card = page.getByRole("region", { name: "Review", exact: true });
  await expect(card.getByText("No review asked for yet.")).toBeVisible();
  await card.getByRole("button", { name: "Request a review" }).click();
  await expect(page.getByText(/^Review request emailed\. Personal link, works once until/)).toBeVisible();
  const status = card.getByRole("definition");
  await expect(card.getByRole("term").filter({ hasText: "Requested" })).toBeVisible();
  await expect(status.filter({ hasText: `rumana-${stamp}@example.com` })).toBeVisible();
  await expect(status.filter({ hasText: "Not yet. The link works until" })).toBeVisible();
  const firstLink = await card.getByTestId("review-link").inputValue();
  expect(new URL(firstLink).pathname).toMatch(/^\/review\/[A-Za-z0-9_-]{43}$/);

  // 2. A reminder resends the same link.
  await card.getByRole("button", { name: "Send reminder" }).click();
  await expect(page.getByText("Reminder emailed.")).toBeVisible();
  await expect(status.filter({ hasText: /^Once, last on/ })).toBeVisible();
  expect(await card.getByTestId("review-link").inputValue()).toBe(firstLink);

  // 3. A new link replaces it: the first one stops working.
  await card.getByRole("button", { name: "Send a new link" }).click();
  await expect(page.getByText(/^Review request emailed\./)).toBeVisible();
  await expect.poll(() => card.getByTestId("review-link").inputValue()).not.toBe(firstLink);
  const link = new URL(await card.getByTestId("review-link").inputValue()).pathname;
  await logged(page, "review-request");

  const ctx = await anonymous(browser);
  const pub = await ctx.newPage();
  await pub.goto(new URL(firstLink).pathname);
  await expect(pub.getByRole("heading", { level: 1 })).toHaveText("This link is no longer active");
  expect((await pub.goto(`/review/${"A".repeat(43)}`))?.status()).toBe(404);

  // 4. The client sends their review: prefilled from the record, a rating is required.
  await pub.goto(link);
  await expect(pub.getByRole("heading", { level: 1 })).toHaveText("Leave a review");
  await expect(pub.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
  const form = pub.getByTestId("review-form");
  await expect(form.getByLabel("Your name")).toHaveValue(name);
  await expect(form.getByLabel(/^Company/)).toHaveValue(company);
  await form.getByLabel("Your review").fill(quote);
  await form.getByRole("button", { name: "Send review" }).click();
  await expect(form.getByText("Pick a rating from 1 to 5.")).toBeVisible();
  await form.getByRole("radio", { name: "5 of 5" }).check();
  await form.getByLabel(/^Role/).fill("Practice manager");
  await form.getByLabel(/Show my review publicly/).check();
  // On a phone the whole form fits the screen.
  await pub.setViewportSize({ width: 375, height: 812 });
  await expect.poll(() => fits(pub)).toBe(true);
  await pub.screenshot({ path: test.info().outputPath("review-375.png"), fullPage: true });
  await form.getByRole("button", { name: "Send review" }).click();
  await expect(pub.getByRole("heading", { name: "Thanks, received" })).toBeVisible();

  // Single use: the link now only thanks them.
  await pub.goto(link);
  await expect(pub.getByRole("heading", { level: 1 })).toHaveText("Thanks, received");
  await expect(pub.getByTestId("review-form")).toHaveCount(0);
  await logged(page, "review-alert");

  // 5. The record shows it was submitted and waits for approval; no open link is left.
  await page.goto(clientUrl);
  await expect(status.filter({ hasText: /^\d{1,2} [A-Z][a-z]{2} \d{4}$/ })).toBeVisible();
  await expect(card.getByText("Waiting for your approval")).toBeVisible();
  await expect(card.getByTestId("review-link")).toHaveCount(0);
  await page.setViewportSize({ width: 375, height: 812 });
  await expect.poll(() => fits(page)).toBe(true);
  await page.setViewportSize({ width: 1440, height: 900 });

  // 6. Testimonials: pending, linked to the client, not on the site until approved.
  const showsOnHome = (n: number) =>
    expect(async () => {
      await pub.goto("/");
      await expect(pub.getByText(quote)).toHaveCount(n, { timeout: 1000 });
    }).toPass({ timeout: 20_000 });
  await showsOnHome(0);
  await page.goto("/admin/testimonials");
  const waiting = page.getByTestId("testimonial-pending").filter({ hasText: quote });
  await expect(waiting).toContainText(name);
  await expect(waiting.getByRole("link", { name: company })).toHaveAttribute("href", new URL(clientUrl).pathname);
  await waiting.getByRole("button", { name: `Approve and publish ${name}` }).click();
  const row = page.getByTestId("testimonial-row").filter({ hasText: quote });
  await expect(row).toContainText("On the site");
  await showsOnHome(1);

  // Put things back: archive and delete it.
  await row.getByRole("button", { name: `Archive ${name}` }).click();
  await page.getByText(/^Archived \(/).click();
  const archived = page.getByTestId("testimonial-archived").filter({ hasText: quote });
  await archived.getByRole("button", { name: `Delete ${name}` }).click();
  await expect(archived).toHaveCount(0);
  await ctx.close();
});

test("portal: a signed-in client leaves private feedback; the owner keeps it, it is never published", async ({ page, browser }) => {
  test.slow();
  const stamp = Date.now().toString(36);
  const name = `Tanvir ${stamp}`;
  const email = `tanvir-${stamp}@example.com`;
  const quote = `Honest feedback for the team only: weekly calls helped a lot (${stamp}).`;
  await autoConfirm(page);
  const clientUrl = await newClient(page, name, `Tanvir Foods ${stamp}`, email);

  // Portal access: invite, then the client accepts and lands in the portal.
  await page.getByRole("region", { name: "Client portal" }).getByRole("button", { name: "Invite to portal" }).click();
  const banner = page.getByText(/Single-use link, valid 72 hours:/);
  await expect(banner).toBeVisible();
  const inviteUrl = /(https?:\/\/\S+\/join\/client\?token=[A-Za-z0-9_-]{43})/.exec((await banner.textContent()) ?? "")?.[1] ?? "";
  const ctx = await anonymous(browser);
  const client = await ctx.newPage();
  await client.goto(new URL(inviteUrl).pathname + new URL(inviteUrl).search);
  await client.getByRole("button", { name: "Accept and open the portal" }).click();
  await expect(client).toHaveURL(/\/portal$/);

  // The portal card opens the same form, prefilled.
  const cardP = client.getByRole("region", { name: "Leave a review" });
  await cardP.getByRole("link", { name: "Leave a review" }).click();
  await expect(client).toHaveURL(/\/portal\/review$/);
  const form = client.getByTestId("review-form");
  await expect(form.getByLabel("Your name")).toHaveValue(name);
  await form.getByRole("radio", { name: "4 of 5" }).check();
  await form.getByLabel("Your review").fill(quote);
  // Left unticked: private feedback.
  await expect(form.getByLabel(/Show my review publicly/)).not.toBeChecked();
  await client.setViewportSize({ width: 375, height: 812 });
  await expect.poll(() => fits(client)).toBe(true);
  await client.screenshot({ path: test.info().outputPath("portal-review-375.png"), fullPage: true });
  await form.getByRole("button", { name: "Send review" }).click();
  await expect(client.getByRole("heading", { name: "Thanks, received" })).toBeVisible();
  await client.goto("/portal");
  await expect(client.getByRole("region", { name: "Thanks, received" })).toBeVisible();
  await client.goto("/portal/review");
  await expect(client.getByTestId("review-form")).toHaveCount(0);
  await ctx.close();

  // The record says it came from the portal; Testimonials offers to keep it, not publish it.
  await page.goto(clientUrl);
  const card = page.getByRole("region", { name: "Review", exact: true });
  await expect(card.getByText(/in the client portal$/)).toBeVisible();
  await expect(card.getByText("Private feedback: they didn't allow it on the site.")).toBeVisible();
  await page.goto("/admin/testimonials");
  const waiting = page.getByTestId("testimonial-pending").filter({ hasText: quote });
  await expect(waiting).toContainText("Private feedback");
  await expect(waiting.getByRole("button", { name: `Approve and publish ${name}` })).toHaveCount(0);
  await waiting.getByRole("button", { name: `Keep as private feedback ${name}` }).click();
  const row = page.getByTestId("testimonial-row").filter({ hasText: quote });
  await expect(row).toContainText("Hidden");
  await expect(row.getByRole("button", { name: `Publish ${name}` })).toHaveCount(0);

  // Put things back.
  await row.getByRole("button", { name: `Archive ${name}` }).click();
  await page.getByText(/^Archived \(/).click();
  const archived = page.getByTestId("testimonial-archived").filter({ hasText: quote });
  await archived.getByRole("button", { name: `Delete ${name}` }).click();
  await expect(archived).toHaveCount(0);
});

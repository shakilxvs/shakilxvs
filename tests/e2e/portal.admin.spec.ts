import { expect, test } from "@playwright/test";
import { autoConfirm } from "./support/confirm";
import { choose } from "./support/controls";

// Client portal end to end on the local PGlite database: the owner bills a client and invites
// them from the client record → the client opens the single-use link, accepts and lands signed in
// on /portal (Better Auth magic-link session, no password) → they see their invoice with its pay
// link and the linked project → the link no longer works → the owner sees the account.

test("invite to portal → accept → the client sees their invoices and projects", async ({ page, browser }) => {
  const stamp = Date.now().toString(36);
  const email = `portal-${stamp}@example.com`;
  await autoConfirm(page);

  // 1. A client with one issued invoice
  await page.goto("/admin/clients/new");
  await page.getByLabel("Name").fill(`Mitu ${stamp}`);
  await page.getByLabel("Company").fill(`Mitu Studio ${stamp}`);
  await page.getByLabel("Billing email").fill(email);
  await page.getByRole("button", { name: "Create client" }).click();
  await expect(page).toHaveURL(/\/admin\/clients\/[0-9a-f-]{36}$/);
  const clientUrl = page.url();

  await page.getByRole("link", { name: "New invoice" }).click();
  await page.getByLabel("Title (optional)").fill(`Portal build ${stamp}`);
  await page.getByLabel("Line 1 description").fill("Design and build");
  await page.getByLabel("Line 1 unit price").fill("900");
  await page.getByRole("button", { name: "Save and issue" }).click();
  await expect(page).toHaveURL(/\/admin\/invoices\/[0-9a-f-]{36}$/);
  const number = ((await page.getByRole("heading", { level: 1, name: /^SX-\d{4}$/ }).textContent()) ?? "").trim();
  expect(number).toMatch(/^SX-\d{4}$/);

  // 2. Link a project and send the invite
  await page.goto(clientUrl);
  const card = page.getByRole("region", { name: "Client portal" });
  await expect(card.getByText("No portal access.")).toBeVisible();
  const projects = card.getByRole("group", { name: "Projects they see" });
  const firstProject = projects.getByRole("checkbox").first();
  const projectTitle = ((await projects.locator("label").first().locator("span").first().textContent()) ?? "").replace(/\s*\(not published\)$/, "").trim();
  await firstProject.check();
  await card.getByRole("button", { name: "Save projects" }).click();
  await expect(page.getByText("Saved. The client sees these projects in their portal.")).toBeVisible();

  await card.getByRole("button", { name: "Invite to portal" }).click();
  const banner = page.getByText(/Single-use link, valid 72 hours:/);
  await expect(banner).toBeVisible();
  const inviteUrl = /(https?:\/\/\S+\/join\/client\?token=[A-Za-z0-9_-]{43})/.exec((await banner.textContent()) ?? "")?.[1] ?? "";
  expect(inviteUrl).not.toBe("");
  const invitePath = new URL(inviteUrl).pathname + new URL(inviteUrl).search;
  await page.reload();
  await expect(card.getByText(`Invite sent to ${email}`)).toBeVisible();

  // 3. The client, signed out, accepts and lands in the portal signed in
  const ctx = await browser.newContext({ storageState: { cookies: [], origins: [] } });
  const client = await ctx.newPage();
  expect((await client.goto("/portal"))?.url()).toMatch(/\/sign-in/);
  await client.goto(invitePath);
  await expect(client.getByRole("heading", { level: 1 })).toContainText(`Welcome, Mitu`);
  await client.getByRole("button", { name: "Accept and open the portal" }).click();
  await expect(client).toHaveURL(/\/portal$/);
  await expect(client.getByRole("heading", { level: 1, name: "Client portal" })).toBeVisible();
  const invoices = client.getByRole("region", { name: "Invoices" });
  await expect(invoices.getByText(number, { exact: true })).toBeVisible();
  await expect(invoices.getByText("USD 900.00")).toBeVisible();
  const pay = invoices.getByRole("link", { name: `Pay ${number}` });
  await expect(pay).toHaveAttribute("href", /^\/pay\/[a-z2-7]{24}$/);
  await expect(client.getByRole("region", { name: "Projects" }).getByText(projectTitle)).toBeVisible();
  // Only their own invoices: the seeded and other test invoices never show.
  await expect(invoices.getByRole("row")).toHaveCount(2);

  // On a phone the portal and its pay page fit the screen (the invoice table scrolls in its own box).
  await client.setViewportSize({ width: 375, height: 812 });
  const fits = () => client.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
  // Waits for layout to settle after the resize: one reading a few ms after setViewportSize can
  // still see the 1440px layout on a busy CI runner (next run 51046339212).
  await expect.poll(fits).toBe(true);
  await client.screenshot({ path: test.info().outputPath("portal-375.png"), fullPage: true });
  // A full page load (plain link): the public pay page keeps its own CSP.
  await pay.click();
  await expect(client).toHaveURL(/\/pay\/[a-z2-7]{24}$/);
  await expect(client.getByText(number).first()).toBeVisible();
  await expect.poll(fits).toBe(true);
  await client.screenshot({ path: test.info().outputPath("pay-375.png"), fullPage: true });
  await client.goto("/portal");

  // 4. The link is single use
  const again = await ctx.newPage();
  await again.goto(invitePath);
  await expect(again.getByText("This invite has already been used.")).toBeVisible();

  // 5. A client can't open the owner console
  expect((await client.goto("/admin"))?.status()).toBe(404);
  await ctx.close();

  // 6. The owner sees the active account
  await page.reload();
  await expect(card.getByText(`Active: ${email}`)).toBeVisible();
});

test("audit log: filter and export CSV", async ({ page }) => {
  await page.goto("/admin/audit");
  await expect(page.getByRole("heading", { level: 1, name: "Audit log" })).toBeVisible();
  await expect(page.getByRole("table")).toBeVisible();
  await choose(page.getByLabel("Action"), "role.grant");
  await page.getByRole("button", { name: "Filter" }).click();
  await expect(page).toHaveURL(/action=role\.grant/);
  const rows = page.getByRole("table").getByRole("row");
  await expect(rows.nth(1)).toContainText("role.grant");
  const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("link", { name: "Export CSV" }).click()]);
  expect(download.suggestedFilename()).toMatch(/^audit-log-\d{4}-\d{2}-\d{2}\.csv$/);
  const csv = await (await download.createReadStream()).toArray().then((c) => Buffer.concat(c).toString("utf8"));
  expect(csv).toContain("time_utc,actor_email,actor_id,action,entity,entity_id,ip,details");
  expect(csv).toContain("role.grant");
});

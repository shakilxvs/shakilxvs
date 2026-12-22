import { expect, test } from "@playwright/test";

// The email center on the local PGlite database. The e2e server runs with EMAIL_SINK=1, so
// "sent" mail goes to a local sink and never reaches Resend or a real inbox.

test("activity, quota and queue are visible", async ({ page }) => {
  await page.goto("/admin/email");
  await expect(page.getByRole("heading", { level: 1, name: "Email center" })).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Email center" }).getByRole("link", { name: "Activity" })).toHaveAttribute("aria-current", "page");
  await expect(page.getByRole("meter", { name: "Daily email limit used" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Free tier" })).toBeVisible();
  await expect(page.getByText(/of 3,000 this month/)).toBeVisible();
  await expect(page.getByRole("heading", { name: "Queue" })).toBeVisible();
  await expect(page.getByRole("form", { name: "Filter the email log" })).toBeVisible();
});

test("template gallery previews light and dark, and test send goes only to me", async ({ page }) => {
  await page.goto("/admin/email/templates");
  const list = page.getByRole("navigation", { name: "Templates" });
  await list.getByRole("link", { name: /announcement/ }).click();
  await expect(page).toHaveURL(/t=announcement/);
  const frame = page.frameLocator("iframe[title='announcement preview, light mode']");
  await expect(frame.locator("body")).toContainText("shakilxvs");

  await page.getByRole("navigation", { name: "Color scheme" }).getByRole("link", { name: "Dark" }).click();
  await expect(page).toHaveURL(/scheme=dark/);
  const dark = page.frameLocator("iframe[title='announcement preview, dark mode']");
  await expect(dark.locator("body")).toContainText("shakilxvs");
  // The dark palette applies: the card turns from white to the dark surface.
  const bg = await dark.locator(".sx-card").first().evaluate((el) => getComputedStyle(el).backgroundColor);
  expect(bg).not.toBe("rgb(255, 255, 255)");

  await page.getByRole("button", { name: "Send test to me" }).click();
  await expect(page.getByText("Test sent to")).toBeVisible();
});

test("compose sends to a seeded record", async ({ page }) => {
  const stamp = Date.now().toString(36);
  page.on("dialog", (d) => void d.accept());

  await page.goto("/admin/clients/new");
  await page.getByLabel("Name").fill(`Mira ${stamp}`);
  // Its own domain, so the log row below is this test's email (the log keeps only the domain).
  const domain = `mira-${stamp}.example.com`;
  await page.getByLabel("Billing email").fill(`mira@${domain}`);
  await page.getByRole("button", { name: "Create client" }).click();
  await expect(page).toHaveURL(/\/admin\/clients\/[0-9a-f-]{36}$/);

  await page.goto("/admin/email/compose");
  await page.getByLabel("Send to").selectOption("client");
  await page.getByLabel("Recipient").selectOption({ label: `Mira ${stamp}` });
  await page.getByLabel("Subject").fill(`Kickoff notes ${stamp}`);
  await page.getByLabel("Message").fill("Thanks for the call.\n\n- Scope agreed\n- **Next:** wireframes");
  await page.getByRole("button", { name: "Send email" }).click();
  await expect(page.getByText(/Sent to Mira/)).toBeVisible();

  await page.goto("/admin/email?template=announcement");
  const sent = page.getByRole("row").filter({ has: page.getByRole("cell", { name: `•••@${domain}`, exact: true }) });
  await expect(sent).toHaveCount(1);
  await expect(sent).toContainText("Sent");
});

test("broadcast to opted-in subscribers runs through the queue", async ({ page }) => {
  const stamp = Date.now().toString(36);
  page.on("dialog", (d) => void d.accept());

  await page.goto("/admin/email/broadcasts/new");
  // Two seeded subscribers confirmed; the pending one is never counted.
  await expect(page.getByText("(2 opted in)").first()).toBeVisible();
  await page.getByLabel("Subject").fill(`Studio news ${stamp}`);
  await page.getByLabel("Message").fill("We shipped something new.");
  await page.getByRole("button", { name: "Create draft" }).click();
  await expect(page).toHaveURL(/\/admin\/email\/broadcasts\/[0-9a-f-]{36}$/);

  await expect(page.locator(".e-big")).toHaveText(/^2 recipients$/);
  await page.getByRole("button", { name: "Send broadcast" }).click();
  await expect(page.getByText(/2 emails queued/)).toBeVisible();

  await page.goto("/admin/email");
  const queue = page.getByRole("region", { name: "Queue" });
  await expect(queue.getByText(/waiting/).first()).toBeVisible();
  await queue.getByRole("button", { name: "Send queued now" }).click();
  await expect(page.getByText(/Queue run: \d+ sent/)).toBeVisible();

  await page.goto("/admin/email/broadcasts");
  const row = page.getByRole("row", { name: new RegExp(`Studio news ${stamp}`) });
  await expect(row).toContainText("2 of 2");
});

test("manual suppression and unsuppress", async ({ page }) => {
  const stamp = Date.now().toString(36);
  page.on("dialog", (d) => void d.accept());
  await page.goto("/admin/email/suppressions");
  const form = page.getByRole("form", { name: "Suppress an address" });
  await form.getByLabel("Email address").fill(`blocked-${stamp}@example.org`);
  const note = `Asked us to stop ${stamp}`;
  await form.getByLabel("Note (optional)").fill(note);
  await form.getByRole("button", { name: "Suppress" }).click();
  await expect(page.getByText("Suppressed. Only sign-in")).toBeVisible();
  await page.reload();
  const row = page.getByRole("row", { name: new RegExp(note) });
  await expect(row).toHaveCount(1);
  await row.getByRole("button", { name: /Unsuppress/ }).click();
  await expect(page.getByText("Removed. This address can receive email again.")).toBeVisible();
});

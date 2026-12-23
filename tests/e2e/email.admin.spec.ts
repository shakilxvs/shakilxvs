import { expect, test } from "@playwright/test";
import { autoConfirm } from "./support/confirm";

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
  // The dark palette applies: the white page turns to the dark surface.
  const bg = await dark.locator(".sx-body").first().evaluate((el) => getComputedStyle(el).backgroundColor);
  expect(bg).not.toBe("rgb(255, 255, 255)");

  await page.getByRole("button", { name: "Send test to me" }).click();
  await expect(page.getByText("Test sent to")).toBeVisible();
});

test("compose: typed address, contact suggestion, Cc, live preview, send", async ({ page }) => {
  const stamp = Date.now().toString(36);
  await autoConfirm(page);

  // A client, so the To field can suggest it while typing.
  await page.goto("/admin/clients/new");
  await page.getByLabel("Name").fill(`Mira ${stamp}`);
  const domain = `mira-${stamp}.example.com`;
  await page.getByLabel("Billing email").fill(`mira@${domain}`);
  await page.getByRole("button", { name: "Create client" }).click();
  await expect(page).toHaveURL(/\/admin\/clients\/[0-9a-f-]{36}$/);

  await page.goto("/admin/email/compose");
  const to = page.getByRole("combobox", { name: "To" });
  // Any typed address becomes a chip…
  const typed = `someone-${stamp}@typed.example.net`;
  await to.fill(typed);
  await to.press("Enter");
  await expect(page.locator(".ec-chip", { hasText: typed })).toBeVisible();
  // …and contacts are suggested by name.
  await to.fill(`Mira ${stamp}`);
  await page.getByRole("option", { name: new RegExp(`Mira ${stamp}`) }).click();
  await expect(page.locator(".ec-chip", { hasText: `mira@${domain}` })).toBeVisible();

  await page.getByRole("button", { name: "Cc", exact: true }).click();
  const cc = page.getByRole("combobox", { name: "Cc" });
  await cc.fill(`copy-${stamp}@example.org`);
  await cc.press("Enter");

  await page.getByLabel("Subject").fill(`Kickoff notes ${stamp}`);
  await page.getByLabel("Preview", { exact: true }).fill("Scope, timeline and next steps");
  const body = page.getByRole("textbox", { name: "Message" });
  await body.click();
  await body.pressSequentially("Thanks for the call today.");
  await page.getByRole("button", { name: "Bold" }).click();
  await body.pressSequentially(" Next: wireframes.");

  // The live preview renders the real email: branded layout, the message and the inbox line.
  const frame = page.frameLocator("iframe[title='Email preview, desktop, light']");
  await expect(frame.locator("body")).toContainText("Thanks for the call today.");
  await expect(frame.locator("body")).toContainText("shakilxvs");
  await expect(page.getByLabel("How it looks in an inbox")).toContainText(`Kickoff notes ${stamp}`);
  await page.getByRole("group", { name: "Screen size" }).getByRole("button", { name: "Phone" }).click();
  await expect(page.frameLocator("iframe[title='Email preview, phone, light']").locator("body")).toContainText("Thanks for the call today.");

  await page.getByRole("button", { name: "Send to 3" }).click();
  await expect(page).toHaveURL(/sent=3/);
  await expect(page.getByText("Sent to 3 people.")).toBeVisible();

  await page.goto("/admin/email?template=compose");
  const sent = page.getByRole("row").filter({ has: page.getByRole("cell", { name: "•••@typed.example.net", exact: true }) });
  await expect(sent.first()).toContainText("Sent");
});

test("editor: heading, text, list and button stay separate blocks", async ({ page }) => {
  await page.goto("/admin/email/compose");
  const body = page.getByRole("textbox", { name: "Message" });
  await body.click();
  await page.getByLabel("Text style").selectOption("h2");
  await body.pressSequentially("Welcome aboard");
  await body.press("Enter");
  // Straight back to plain text: the toolbar must act on the new line, not the heading.
  await page.getByLabel("Text style").selectOption("h2");
  await page.getByLabel("Text style").selectOption("p");
  await body.pressSequentially("Thanks for the call.");
  await body.press("Enter");
  await page.getByRole("button", { name: "Bulleted list" }).click();
  await body.pressSequentially("Four pages");
  await body.press("Enter");
  await body.press("Enter");
  await body.pressSequentially("Reply soon.");
  await page.getByRole("button", { name: "Button", exact: true }).click();
  await page.getByLabel("Button text").fill("View the proposal");
  await page.getByLabel("Button link").fill("shakilxvs.com/proposal");
  await page.getByRole("button", { name: "Insert" }).click();
  await expect
    .poll(async () => JSON.parse(await page.locator("input[name=body]").inputValue()))
    .toEqual([
      { t: "h2", runs: [{ v: "Welcome aboard" }] },
      { t: "p", runs: [{ v: "Thanks for the call." }] },
      { t: "ul", items: [[{ v: "Four pages" }]] },
      { t: "p", runs: [{ v: "Reply soon." }] },
      { t: "button", label: "View the proposal", href: "https://shakilxvs.com/proposal", align: "left" },
    ]);
  const frame = page.frameLocator("iframe[title='Email preview, desktop, light']");
  await expect(frame.locator("h2", { hasText: "Welcome aboard" })).toBeVisible();
  // Previews point our own links at the admin's origin, so the stored link above is the one to check.
  await expect(frame.getByRole("link", { name: "View the proposal" })).toBeVisible();
});

test("compose: save a draft, schedule it, then cancel", async ({ page }) => {
  const stamp = Date.now().toString(36);
  await autoConfirm(page);
  await page.goto("/admin/email/compose");
  const to = page.getByRole("combobox", { name: "To" });
  await to.fill(`later-${stamp}@example.com`);
  await to.press("Enter");
  await page.getByLabel("Subject").fill(`Later ${stamp}`);
  await page.getByRole("textbox", { name: "Message" }).fill("A note for tomorrow.");
  await page.getByRole("button", { name: "Save draft" }).click();
  await expect(page).toHaveURL(/draft=[0-9a-f-]{36}/);
  await expect(page.getByRole("region", { name: "Drafts" }).getByRole("link", { name: new RegExp(`Later ${stamp}`) })).toBeVisible();
  await expect(page.locator(".ec-chip", { hasText: `later-${stamp}@example.com` })).toBeVisible();

  await page.getByRole("button", { name: "Schedule…" }).click();
  const when = new Date(Date.now() + 26 * 3600_000);
  const p = (n: number) => String(n).padStart(2, "0");
  // The date field, then its time field (typed; the list is for picking).
  await page.getByLabel("Send on").fill(`${when.getFullYear()}-${p(when.getMonth() + 1)}-${p(when.getDate())}`);
  await page.getByRole("combobox", { name: "Time" }).fill(`${p(when.getHours())}:${p(when.getMinutes())}`);
  await page.getByRole("button", { name: "Schedule email" }).click();
  await expect(page).toHaveURL(/scheduled=/);
  const scheduled = page.getByRole("region", { name: "Scheduled" });
  const row = scheduled.getByRole("listitem").filter({ hasText: `Later ${stamp}` });
  await expect(row).toBeVisible();
  await row.getByRole("button", { name: "Cancel" }).click();
  await expect(page.getByText("Cancelled. It won't be sent.")).toBeVisible();
  await page.reload();
  await expect(scheduled.getByText(`Later ${stamp}`)).toHaveCount(0);
});

test("signatures: create one and sign an email with it", async ({ page }) => {
  const stamp = Date.now().toString(36);
  await autoConfirm(page);
  await page.goto("/admin/email/signatures?s=new");
  await page.getByLabel("Name of this signature").fill(`Studio ${stamp}`);
  await page.getByLabel("Sign with").fill(`Sam Rivera ${stamp}`);
  await page.getByLabel("Title").fill("Founder");
  await page.getByLabel("Phone").fill("+880 1700 000000");
  await page.getByRole("button", { name: "Add a link" }).click();
  await page.getByLabel("Links 1 label").fill("Book a call");
  await page.getByLabel("Links 1 link").fill("https://shakilxvs.com/contact");
  const preview = page.frameLocator("iframe[title='Email preview, desktop, light']");
  await expect(preview.locator("body")).toContainText(`Sam Rivera ${stamp}`);
  await page.getByRole("button", { name: "Save signature" }).click();
  await expect(page).toHaveURL(/s=[0-9a-f-]{36}/);
  await expect(page.getByRole("navigation", { name: "Signatures" }).getByRole("link", { name: new RegExp(`Studio ${stamp}`) })).toBeVisible();

  await page.goto("/admin/email/compose");
  const option = await page.locator("#ec-sig option", { hasText: `Studio ${stamp}` }).getAttribute("value");
  await page.getByLabel("Signature").selectOption(option!);
  await page.getByLabel("Subject").fill(`Signed ${stamp}`);
  await page.getByRole("textbox", { name: "Message" }).fill("Hello there.");
  const frame = page.frameLocator("iframe[title='Email preview, desktop, light']");
  await expect(frame.locator("body")).toContainText(`Sam Rivera ${stamp}`);
  await expect(frame.locator("body")).toContainText("Book a call");
});

test("saved template: create it, then start an email from it", async ({ page }) => {
  const stamp = Date.now().toString(36);
  await page.goto("/admin/email/templates?mine=new");
  await page.getByLabel("Name", { exact: true }).fill(`Kickoff ${stamp}`);
  await page.getByLabel("Subject").fill(`Welcome aboard ${stamp}`);
  await page.getByRole("textbox", { name: "Message" }).fill("Here is how we work together.");
  await page.getByRole("button", { name: "Save template" }).click();
  await expect(page).toHaveURL(/mine=[0-9a-f-]{36}/);
  await page.getByRole("link", { name: "Write an email from it" }).click();
  await expect(page).toHaveURL(/compose\?template=/);
  await expect(page.getByLabel("Subject")).toHaveValue(`Welcome aboard ${stamp}`);
  await expect(page.getByRole("textbox", { name: "Message" })).toContainText("Here is how we work together.");
});

test("invoice: email the pay link to any address with a Cc", async ({ page }) => {
  const stamp = Date.now().toString(36);
  await autoConfirm(page);
  await page.goto("/admin/clients/new");
  await page.getByLabel("Name").fill(`Noor ${stamp}`);
  await page.getByLabel("Billing email").fill(`noor-${stamp}@example.com`);
  await page.getByRole("button", { name: "Create client" }).click();
  await expect(page).toHaveURL(/\/admin\/clients\/[0-9a-f-]{36}$/);
  await page.getByRole("link", { name: "New invoice" }).click();
  await page.getByLabel("Line 1 description").fill("Brand refresh");
  await page.getByLabel("Line 1 unit price").fill("800");
  await page.getByRole("button", { name: "Save and issue" }).click();
  await expect(page).toHaveURL(/\/admin\/invoices\/[0-9a-f-]{36}$/);
  const invoiceId = page.url().split("/").pop()!;

  await page.goto(`/admin/payments?inv=${invoiceId}`);
  const panel = page.getByRole("region", { name: /^SX-\d{4}$/ });
  await panel.getByText("Email invoice…").click();
  const form = panel.getByRole("form", { name: "Email invoice" });
  await expect(form.getByLabel("To", { exact: true })).toHaveValue(`noor-${stamp}@example.com`);
  const finance = `finance-${stamp}@accounts.example.net`;
  await form.getByLabel("To", { exact: true }).fill(finance);
  await form.getByLabel("Cc (optional)").fill(`noor-${stamp}@example.com`);
  await form.getByLabel(/Just the pay link/).check();
  await form.getByLabel("Note (optional)").fill("For the April retainer.");
  await form.getByRole("button", { name: "Send email" }).click();
  await expect(panel.getByText("Pay link sent to 2 addresses.")).toBeVisible();
  // It never changes the invoice: still waiting for payment.
  await page.reload();
  await expect(panel.getByText("No proof yet.")).toBeVisible();
  await expect(panel.getByText(/Pay link emailed to 2 addresses/)).toBeVisible();

  await page.goto("/admin/email?template=invoice-issued");
  await expect(page.getByRole("row").filter({ has: page.getByRole("cell", { name: "•••@accounts.example.net", exact: true }) }).first()).toBeVisible();
});

test("broadcast to opted-in subscribers runs through the queue", async ({ page }) => {
  const stamp = Date.now().toString(36);
  await autoConfirm(page);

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
  await autoConfirm(page);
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

test("footer switches: turning off the contact email hides it in the preview, until it is turned back on", async ({ page }) => {
  await page.goto("/admin/email/templates?t=_layout");
  const form = page.getByRole("form", { name: /^Text of/ });
  const preview = page.frameLocator('[data-testid="email-preview"]');
  const email = preview.locator('a[href^="mailto:"]');
  const toggle = form.getByRole("switch", { name: "Contact email" });

  // On by default: the footer shows the contact email and the company name.
  await expect(toggle).toBeChecked();
  await expect(email).toHaveCount(1);
  const address = (await email.textContent())!.trim();

  // Off: the live preview drops the line at once (nothing saved yet).
  await toggle.uncheck();
  await expect(email).toHaveCount(0);
  await expect(preview.locator("body")).not.toContainText(address);
  await expect(preview.locator("body")).toContainText("shakilxvs");
  await expect(preview.getByRole("link", { name: "Privacy" })).toBeVisible();

  // Saved, it stays off after a reload.
  await form.getByRole("button", { name: "Save text" }).click();
  await expect(page.getByText("Text saved. New emails use it.")).toBeVisible();
  await page.reload();
  await expect(form.getByRole("switch", { name: "Contact email" })).not.toBeChecked();
  await expect(email).toHaveCount(0);

  // Back to the built-in footer: the line returns.
  await form.getByRole("button", { name: "Use the built-in text" }).click();
  await page.getByRole("alertdialog", { name: "Go back to the built-in text for this email?" }).getByRole("button", { name: "Use the built-in text" }).click();
  await expect(page.getByText("Back to the built-in text.")).toBeVisible();
  await expect(form.getByRole("switch", { name: "Contact email" })).toBeChecked();
  await expect(email).toHaveCount(1);
});

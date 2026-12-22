import { expect as base, test, type Page } from "@playwright/test";
import { autoConfirm } from "./support/confirm";
import { alertLogged } from "./support/email-log";

// Whole lifecycles in one test, run beside the rest of the suite: allow for a busy server.
const expect = base.configure({ timeout: 20_000 });
test.describe.configure({ timeout: 120_000 });

// Add → edit → archive → restore → delete for the admin modules outside the shared content
// lifecycle (records.admin.spec.ts covers projects, services, insights, LogBook, shop and roles).
// Each test makes its own rows on the local PGlite database, stamped so parallel runs don't clash.

const stamp = () => `${Date.now().toString(36)}${Math.floor(Math.random() * 1e4)}`;
const status = (page: Page, text: string | RegExp) => page.locator(".a-banner").filter({ hasText: text }).first();
const danger = (page: Page) => page.getByRole("region", { name: "Delete" });

test.beforeEach(async ({ page }) => {
  await autoConfirm(page);
});

test("client mark: add, edit, hide, show, hide and delete", async ({ page }) => {
  const name = `Mark ${stamp()}`;
  await page.goto("/admin/logos/new");
  await page.getByLabel("Client name").fill(name);
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page).toHaveURL(/\/admin\/logos$/);

  await page.getByRole("link", { name, exact: true }).click();
  await page.getByLabel("Client name").fill(`${name} edited`);
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page).toHaveURL(/\/admin\/logos$/);
  const row = page.getByRole("row").filter({ hasText: `${name} edited` });
  await expect(row).toContainText("Shown");

  // A shown mark can't be deleted; hide (archive) and show (restore) it from the list.
  await page.getByRole("link", { name: `${name} edited`, exact: true }).click();
  await expect(danger(page)).toContainText("to hide it");
  await page.goBack();
  await row.getByRole("button", { name: /^Hide/ }).click();
  await expect(row).toContainText("Hidden");
  await row.getByRole("button", { name: /^Show/ }).click();
  await expect(row).toContainText("Shown");
  await row.getByRole("button", { name: /^Hide/ }).click();
  await expect(row).toContainText("Hidden");

  await page.getByRole("link", { name: `${name} edited`, exact: true }).click();
  await danger(page).getByRole("button", { name: "Delete permanently" }).click();
  await expect(page).toHaveURL(/\/admin\/logos\?deleted=1$/);
  await expect(page.getByText("Deleted for good.")).toBeVisible();
  await expect(page.getByRole("link", { name: `${name} edited`, exact: true })).toHaveCount(0);
});

test("application form: add, rename, archive, restore, archive and delete", async ({ page }) => {
  const name = `Form ${stamp()}`;
  await page.goto("/admin/forms/new");
  await page.getByLabel("Name", { exact: true }).fill(name);
  await page.getByRole("button", { name: "Save form" }).click();
  await expect(page).toHaveURL(/\/admin\/forms\/[0-9a-f-]{36}$/);
  await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();

  await page.getByLabel("Name", { exact: true }).fill(`${name} edited`);
  await page.getByRole("button", { name: "Save form" }).click();
  await page.reload();
  await expect(page.getByLabel("Name", { exact: true })).toHaveValue(`${name} edited`);

  await expect(danger(page)).toContainText("Archive this form to delete it.");
  await page.getByRole("button", { name: "Archive form" }).click();
  await expect(page.getByRole("button", { name: "Restore form" })).toBeVisible();
  await page.getByRole("button", { name: "Restore form" }).click();
  await expect(page.getByRole("button", { name: "Archive form" })).toBeVisible();
  await page.getByRole("button", { name: "Archive form" }).click();

  await danger(page).getByRole("button", { name: "Delete permanently" }).click();
  await expect(page).toHaveURL(/\/admin\/forms\?deleted=1$/);
  await expect(page.getByRole("link", { name: `${name} edited` })).toHaveCount(0);
});

test("announcement: post, archive, restore, archive and delete", async ({ page }) => {
  const title = `Note ${stamp()}`;
  await page.goto("/admin/announcements");
  const form = page.getByRole("form", { name: "New announcement" });
  await form.getByLabel("Title").fill(title);
  await form.getByLabel("Message").fill("Office closed on Friday.");
  await form.getByRole("button", { name: "Post to the hub" }).click();
  await expect(status(page, "Posted to the team hub.")).toBeVisible();

  const live = page.getByRole("listitem").filter({ hasText: title });
  await live.getByRole("button", { name: "Archive" }).click();
  const archived = page.getByRole("list", { name: "Archived" }).getByRole("listitem").filter({ hasText: title });
  await expect(archived).toBeVisible();
  await archived.getByRole("button", { name: "Restore" }).click();
  await expect(page.getByRole("list", { name: "Archived" }).getByText(title)).toHaveCount(0);

  await page.getByRole("listitem").filter({ hasText: title }).getByRole("button", { name: "Archive" }).click();
  await page.getByRole("list", { name: "Archived" }).getByRole("listitem").filter({ hasText: title }).getByRole("button", { name: "Delete" }).click();
  await expect(page.getByText(title)).toHaveCount(0);
});

test("client and draft invoice: add, duplicate, delete; archive, restore and delete the client", async ({ page }) => {
  const s = stamp();
  await page.goto("/admin/clients/new");
  await page.getByLabel("Name").fill(`Client ${s}`);
  await page.getByLabel("Billing email").fill(`client-${s}@example.com`);
  await page.getByRole("button", { name: "Create client" }).click();
  await expect(page).toHaveURL(/\/admin\/clients\/[0-9a-f-]{36}$/);
  const clientUrl = page.url();

  // A draft invoice: duplicate it, then delete both drafts.
  await page.getByRole("link", { name: "New invoice" }).click();
  await page.getByLabel("Line 1 description").fill("Design");
  await page.getByLabel("Line 1 unit price").fill("100");
  await page.getByRole("button", { name: "Save draft" }).click();
  await expect(page).toHaveURL(/\/admin\/invoices\/[0-9a-f-]{36}$/);
  const draftUrl = page.url();
  await page.getByRole("button", { name: "Duplicate" }).click();
  await expect(page).toHaveURL(/\/admin\/invoices\/[0-9a-f-]{36}\?copied=1$/);
  await expect(page.getByText("New draft copied, dated today.")).toBeVisible();
  await expect(page.getByLabel("Line 1 description")).toHaveValue("Design");
  await danger(page).getByRole("button", { name: "Delete draft" }).click();
  await expect(page).toHaveURL(/\/admin\/payments$/);
  await page.goto(draftUrl);
  await danger(page).getByRole("button", { name: "Delete draft" }).click();
  await expect(page).toHaveURL(/\/admin\/payments$/);
  expect((await page.request.get(draftUrl)).status()).toBe(404);

  // Archive, restore, archive again, then delete (no invoices left).
  await page.goto(clientUrl);
  await page.getByRole("button", { name: "Archive client" }).click();
  await expect(page.getByRole("button", { name: "Restore client" })).toBeVisible();
  await page.getByRole("button", { name: "Restore client" }).click();
  await expect(page.getByRole("button", { name: "Archive client" })).toBeVisible();
  await expect(danger(page)).toHaveCount(0);
  await page.getByRole("button", { name: "Archive client" }).click();
  await danger(page).getByRole("button", { name: "Delete permanently" }).click();
  await expect(page).toHaveURL(/\/admin\/clients\?deleted=1$/);
  await expect(page.getByText(`Client ${s}`)).toHaveCount(0);
});

test("inquiry: arrives, archive, move back, archive and delete", async ({ page, browser }) => {
  const s = stamp();
  const visitor = await browser.newContext({ storageState: { cookies: [], origins: [] } });
  const pub = await visitor.newPage();
  await pub.goto("/contact/general");
  await pub.getByLabel("Name", { exact: true }).fill(`Visitor ${s}`);
  await pub.getByLabel("Email", { exact: true }).fill(`visitor-${s}@example.com`);
  await pub.getByLabel("Your message").fill("Just saying hello to the studio.");
  await pub.getByRole("checkbox", { name: /^I agree to the privacy notice/ }).check();
  await pub.getByRole("button", { name: "Send message" }).click();
  await expect(pub.locator("strong").filter({ hasText: /^CO-/ }).first()).toBeVisible();
  const ref = ((await pub.locator("strong").filter({ hasText: /^CO-/ }).first().textContent()) ?? "").trim();
  await visitor.close();

  await page.goto(`/admin/inquiries?q=${encodeURIComponent(ref)}`);
  await page.getByRole("row").filter({ hasText: ref }).getByRole("link", { name: `Visitor ${s}` }).click();
  await expect(page).toHaveURL(/\/admin\/inquiries\/[0-9a-f-]{36}$/);
  await expect(danger(page)).toHaveCount(0);
  await page.getByRole("button", { name: "Archive" }).click();
  await expect(page.getByRole("button", { name: "Move back to inbox" })).toBeVisible();
  await page.getByRole("button", { name: "Move back to inbox" }).click();
  await expect(page.getByRole("button", { name: "Archive" })).toBeVisible();
  await page.getByRole("button", { name: "Archive" }).click();
  await danger(page).getByRole("button", { name: "Delete permanently" }).click();
  await expect(page).toHaveURL(/\/admin\/inquiries\?view=archived&deleted=1$/);
  await expect(page.getByText(`Visitor ${s}`)).toHaveCount(0);
});

test("application: arrives, archive, restore, archive and delete", async ({ page, browser }) => {
  const s = stamp();
  const visitor = await browser.newContext({ storageState: { cookies: [], origins: [] } });
  const pub = await visitor.newPage();
  await pub.goto("/careers");
  const form = pub.getByRole("form", { name: "General application" });
  await form.getByLabel("Name").fill(`Applicant ${s}`);
  await form.getByLabel("Email").fill(`applicant-${s}@example.com`);
  await form.getByLabel("Link to your CV").fill("https://example.com/cv.pdf");
  await form.getByRole("checkbox", { name: /I agree that shakilxvs may store my application/ }).check();
  await form.getByRole("button", { name: "Send application" }).click();
  await expect(pub.getByText(/Reference AP-/)).toBeVisible();
  await visitor.close();
  // The admin inbox is alerted (the local sink records it; nothing is sent).
  await alertLogged(page, "application-alert");

  await page.goto(`/admin/applications?q=${s}`);
  await page.getByRole("link", { name: `Applicant ${s}` }).first().click();
  await expect(page).toHaveURL(/\/admin\/applications\/[0-9a-f-]{36}$/);
  const appUrl = page.url();
  await page.getByRole("button", { name: "Archive", exact: true }).click();
  await expect(page).toHaveURL(/\/admin\/applications$/);

  // Archived applications have their own view now, with Restore and Delete.
  await page.getByRole("link", { name: "Archived", exact: true }).click();
  await page.getByRole("link", { name: `Applicant ${s}` }).first().click();
  await page.getByRole("button", { name: "Restore to the pipeline" }).click();
  await expect(page.getByText("Restored. It is back in the list.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Archive", exact: true })).toBeVisible();

  await page.getByRole("button", { name: "Archive", exact: true }).click();
  // Archive asks first (an in-app dialog), so wait for it to land before leaving the page.
  await expect(page).toHaveURL(/\/admin\/applications$/);
  await page.goto(appUrl);
  await danger(page).getByRole("button", { name: "Delete permanently" }).click();
  await expect(page).toHaveURL(/\/admin\/applications\?archived=1&deleted=1$/);
  expect((await page.request.get(appUrl)).status()).toBe(404);
});

import { expect, test } from "@playwright/test";
import { autoConfirm } from "./support/confirm";

// Contacts: import a CSV (preview first, kept out of Klaviyo), find the contact, set its type by
// hand, email it from its page, and the bulk bar on the list (type, Klaviyo hold). Its own addresses (a stamp) so parallel specs don't clash.

test("import a CSV, edit a contact and use the bulk bar", async ({ page }) => {
  // Random tail: other specs stamp with Date.now too and may start in the same millisecond.
  const stamp = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const a = `ct-a-${stamp}@example.com`;
  const b = `ct-b-${stamp}@example.com`;
  await page.goto("/admin/contacts");
  await expect(page.getByRole("heading", { level: 1, name: "Contacts" })).toBeVisible();

  await page.getByRole("button", { name: "Import CSV" }).click();
  const dialog = page.getByRole("dialog", { name: "Import contacts" });
  const csv = `\uFEFFFirst Name,Last Name,E-mail,Phone Number\nAna,Lopez ${stamp},${a.toUpperCase()},+1 555\nBo,,${b},\nBad,,not-an-email,\nAna again,,${a},\n`;
  await dialog.getByLabel("CSV file").setInputFiles({ name: "list.csv", mimeType: "text/csv", buffer: Buffer.from(csv) });
  await dialog.getByText("Applicants", { exact: true }).click();
  await dialog.getByRole("button", { name: "Preview" }).click();
  const counts = dialog.getByRole("definition");
  await expect(counts).toHaveText(["2", "0", "1", "1"]);
  await expect(dialog.getByText("1 row without a valid email")).toBeVisible();
  await dialog.getByRole("checkbox", { name: "Keep these out of Klaviyo" }).check();
  await dialog.getByRole("button", { name: "Import 2 contacts" }).click();
  await expect(dialog.getByText(/Imported\. 2 new, 0 updated, 2 skipped\. New ones are kept out of Klaviyo/)).toBeVisible();
  await dialog.getByRole("button", { name: "Done" }).click();

  await page.getByRole("searchbox", { name: "Search contacts" }).fill(stamp);
  await page.getByRole("searchbox", { name: "Search contacts" }).press("Enter");
  const table = page.getByRole("table");
  await expect(table.getByRole("row")).toHaveCount(3);
  await expect(table.getByRole("row", { name: new RegExp(`Ana Lopez ${stamp}`) })).toContainText("Applicant");
  await expect(table.getByText("Admin only")).toHaveCount(2);
  // The Klaviyo filter: both are Admin only, none sync.
  await page.getByRole("navigation", { name: "Filter contacts by Klaviyo" }).getByRole("link", { name: /^Klaviyo/ }).click();
  await expect(page.getByText("No contacts match")).toBeVisible();
  await page.getByRole("navigation", { name: "Filter contacts by Klaviyo" }).getByRole("link", { name: /^Admin only/ }).click();
  await expect(page).toHaveURL(/klaviyo=hold/);
  await expect(table.getByRole("row")).toHaveCount(3);

  // The bulk bar appears with a selection; select-all picks both.
  await table.getByRole("checkbox", { name: /^Select all/ }).check();
  const bar = page.getByRole("toolbar", { name: "Selected contacts" });
  await expect(bar.getByText("2 selected")).toBeVisible();
  await expect(bar.getByRole("link", { name: "Email selected" })).toHaveAttribute("href", new RegExp(`bcc=.*${encodeURIComponent(b)}`));
  // Send to Klaviyo clears the hold (sync itself is off outside production).
  await bar.getByRole("button", { name: "Send to Klaviyo" }).click();
  await expect(page.getByText("Cleared the hold on 2 contacts. Klaviyo sync is off here, so nothing was sent.")).toBeVisible();
  await page.goto(`/admin/contacts?q=${stamp}`);
  await expect(table.getByRole("row")).toHaveCount(3);
  await expect(table.getByText("Admin only")).toHaveCount(0);

  // Klaviyo sync is off outside production: the dialog says so and sends nothing.
  await page.getByRole("button", { name: "Sync all to Klaviyo" }).click();
  const sync = page.getByRole("dialog", { name: "Sync all to Klaviyo" });
  await expect(sync.getByText(/Nobody is subscribed/)).toBeVisible();
  await sync.getByRole("button", { name: "Start sync" }).click();
  await expect(sync.getByRole("alert")).toHaveText("Klaviyo sync is off here. It runs on the live site.");
  await sync.getByRole("button", { name: "Cancel" }).click();
  await expect(sync).toBeHidden();

  await table.getByRole("checkbox", { name: /^Select all/ }).check();
  await bar.getByLabel("New type").selectOption("client");
  await bar.getByRole("button", { name: "Set type" }).click();
  await expect(page.getByText("Moved 2 contacts to Clients.")).toBeVisible();
  await expect(table.getByRole("row", { name: new RegExp(b) })).toContainText("Client");

  // Detail: edit and lock the type, then Send email opens the composer with them in To.
  await table.getByRole("link", { name: `Ana Lopez ${stamp}` }).click();
  await expect(page).toHaveURL(/\/admin\/contacts\/[0-9a-f-]{36}$/);
  await expect(page.getByRole("heading", { level: 1, name: `Ana Lopez ${stamp}` })).toBeVisible();
  await page.getByText("General", { exact: true }).click();
  await page.getByLabel("Notes").fill("Met at the fair");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Saved. The type stays as you set it.")).toBeVisible();
  await expect(page.getByText("Set by you, so new activity never changes it.")).toBeVisible();
  // Keep this one out of Klaviyo from its page.
  await page.getByRole("switch", { name: "Keep out of Klaviyo" }).check();
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Saved. Kept out of Klaviyo, in Admin only.")).toBeVisible();
  await expect(page.getByText("Admin only, kept out of Klaviyo")).toBeVisible();
  await page.getByRole("link", { name: "Send email" }).click();
  await expect(page).toHaveURL(/\/admin\/email\/compose\?to=/);
  await expect(page.getByText(a, { exact: true })).toBeVisible();

  // Delete both from the list.
  await autoConfirm(page);
  await page.goto(`/admin/contacts?q=${stamp}`);
  await page.getByRole("table").getByRole("checkbox", { name: /^Select all/ }).check();
  await page.getByRole("toolbar", { name: "Selected contacts" }).getByRole("button", { name: "Delete" }).click();
  await expect(page.getByText("Deleted 2 contacts.")).toBeVisible();
  await expect(page.getByText(`No contacts match “${stamp}”.`)).toBeVisible();
});

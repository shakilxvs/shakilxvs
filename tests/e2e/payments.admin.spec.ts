import { expect, test } from "@playwright/test";
import { autoConfirm } from "./support/confirm";

// The whole invoice journey on the local PGlite database: the admin bills a client, the client
// sends proof on the public pay page, and only the admin's confirmation marks it paid.
const PNG = Buffer.from("89504e470d0a1a0a0000000d4948445200000001000000010806000000", "hex");

test("invoice → pay page → proof → admin verifies → paid", async ({ page, browser }) => {
  const stamp = Date.now().toString(36);
  await autoConfirm(page);

  // 1. Client
  await page.goto("/admin/clients/new");
  await expect(page.getByRole("heading", { level: 1, name: "New client" })).toBeVisible();
  await page.getByLabel("Name").fill(`Ayesha ${stamp}`);
  await page.getByLabel("Billing email").fill(`ayesha-${stamp}@example.com`);
  await page.getByRole("button", { name: "Create client" }).click();
  await expect(page).toHaveURL(/\/admin\/clients\/[0-9a-f-]{36}$/);

  // 2. Invoice, issued
  await page.getByRole("link", { name: "New invoice" }).click();
  await expect(page).toHaveURL(/\/admin\/invoices\/new\?client=/);
  await page.getByLabel("Title (optional)").fill(`Website build ${stamp}`);
  await page.getByLabel("Line 1 description").fill("Design and build");
  await page.getByLabel("Line 1 unit price").fill("1,500");
  await expect(page.getByLabel("Totals")).toContainText("USD 1,500.00");
  await page.getByRole("button", { name: "Save and issue" }).click();
  await expect(page).toHaveURL(/\/admin\/invoices\/[0-9a-f-]{36}$/);
  const invoiceId = page.url().split("/").pop()!;

  await page.goto(`/admin/payments?inv=${invoiceId}`);
  const panel = page.getByRole("region", { name: /^SX-\d{4}$/ });
  await expect(panel.getByText("No proof yet.")).toBeVisible();
  const link = (await panel.locator(".p-link").textContent()) ?? "";
  const ref = link.match(/\/pay\/([a-z2-7]{24})/)?.[1];
  expect(ref).toBeTruthy();

  // 3. The client, signed out, pays and uploads proof
  const client = await browser.newContext({ storageState: { cookies: [], origins: [] } });
  const pay = await client.newPage();
  await pay.goto(`/pay/${ref}`);
  await expect(pay.getByRole("heading", { level: 1 })).toContainText("Pay invoice");
  await expect(pay.getByText("USD 1,500.00").first()).toBeVisible();
  await expect(pay.getByRole("tablist", { name: "Payment methods" })).toBeVisible();
  const form = pay.getByRole("form", { name: "Upload payment proof" });
  await form.getByLabel("Bank reference").fill(`TRX-${stamp}`);
  await form.getByLabel("Receipt or screenshot").setInputFiles({ name: "receipt.png", mimeType: "image/png", buffer: PNG });
  await form.getByRole("button", { name: "Send proof" }).click();
  await expect(pay.getByText("Proof received, awaiting confirmation")).toBeVisible();

  // Proof alone never pays: the invoice waits for the owner.
  await page.reload();
  await expect(panel.getByText("Proof received").first()).toBeVisible();
  await expect(panel.getByText(`TRX-${stamp}`)).toBeVisible();

  // 4. The admin ticks the three checks and confirms
  const confirm = panel.getByRole("button", { name: "Confirm payment" });
  await confirm.click({ force: true }); // aria-disabled until all three are ticked
  await expect(panel.getByText("Tick all three checks first.")).toBeVisible();
  for (const box of await panel.getByRole("checkbox").all()) await box.check();
  await confirm.click();
  const dialog = page.getByRole("dialog", { name: /Confirm USD 1,500\.00/ });
  await expect(dialog).toBeVisible();
  await dialog.getByRole("button", { name: "Yes, confirm payment" }).click();
  await expect(panel.getByText(/^Paid\./)).toBeVisible();
  await page.reload();
  await expect(panel.getByText(/^Paid\./)).toBeVisible();
  await expect(panel.getByText(/RC-\d{4}/)).toBeVisible();

  // 5. The pay page shows it settled
  await pay.reload();
  await expect(pay.getByText("Paid in full. Thank you.")).toBeVisible();
  await client.close();
});

test("pay links are unguessable and private", async ({ browser }) => {
  const context = await browser.newContext({ storageState: { cookies: [], origins: [] } });
  const page = await context.newPage();
  expect((await page.goto("/pay/aaaaaaaaaaaaaaaaaaaaaaaa"))?.status()).toBe(404);
  expect((await page.goto("/pay/SX-0001"))?.status()).toBe(404);
  const res = await page.request.post("/api/pay/aaaaaaaaaaaaaaaaaaaaaaaa/proof", { multipart: { method: "bank" } });
  expect(res.status()).toBe(404);
  await page.goto("/admin/payments");
  await expect(page).toHaveURL(/\/sign-in\?next=/);
  await context.close();
});

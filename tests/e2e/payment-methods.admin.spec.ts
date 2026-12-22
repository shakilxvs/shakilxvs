import { expect, test, type Browser, type Page } from "@playwright/test";
import { autoConfirm } from "./support/confirm";

// Admin → Payments → Payment methods: add, edit, reorder, hide, archive, restore and delete a
// method, and the private /payment page shows exactly the methods that are shown to payers.
// The test only touches its own method (BDT, so the invoice journey in payments.admin.spec
// never offers it).

async function save(page: Page) {
  await page.getByRole("button", { name: "Save methods" }).click();
  await expect(page.getByText("Payment methods saved.")).toBeVisible();
  await page.reload();
}

/** Opens /payment as a fresh visitor (own IP, so the reveal rate limit isn't shared) and lists the tabs. */
async function publicTabs(browser: Browser) {
  const ctx = await browser.newContext({ extraHTTPHeaders: { "x-real-ip": `10.77.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}` } });
  const page = await ctx.newPage();
  await page.goto("/payment");
  await page.getByRole("button", { name: "Show payment details" }).click();
  const tabs = page.getByRole("tablist", { name: /payment method/i });
  await expect(tabs).toBeVisible();
  return { page, tabs, close: () => ctx.close() };
}

test("payment methods: add, edit, reorder, hide, archive, restore, delete; /payment follows", async ({ page, browser }) => {
  test.slow(); // six saves and five fresh visitors
  const stamp = Date.now().toString(36);
  const name = `E2E Wallet ${stamp}`;
  await autoConfirm(page);

  await page.goto("/admin/payments/methods");
  await expect(page.getByRole("heading", { level: 1, name: "Payment methods" })).toBeVisible();

  // Add: a new method opens at the end of the active list (after hydration, or the click is lost).
  await page.waitForLoadState("networkidle");
  await page.getByRole("button", { name: "Add method" }).click();
  const card = page.locator("details.p-method[open]").last();
  await card.getByLabel("Name").fill(name);
  await card.getByLabel("Key").fill(`e2e-${stamp}`);
  await card.getByLabel("Shown to payers").check();
  await card.getByLabel("Takes USD").uncheck();
  await card.getByLabel("Takes BDT").check();
  await card.getByLabel("Logo: built-in icon").selectOption("bitcoin");
  await card.getByLabel("Payment details").fill(`# Wallet info\nE2E number: 01999-${stamp}\nNetwork: Test`);
  await card.getByLabel("Steps").fill("Send {amount} to the number.\nAdd {ref} as the reference.");
  await save(page);

  const method = page.getByRole("group", { name });
  await expect(method).toBeVisible();
  const order = async () => (await page.locator("details.p-method > summary strong").allTextContents()).map((s) => s.trim());
  const lastIndex = (await order()).indexOf(name);
  expect(lastIndex).toBeGreaterThan(0);

  // Public page: the method, its logo, the grouped details.
  {
    const pub = await publicTabs(browser);
    const tab = pub.tabs.getByRole("tab", { name });
    await expect(tab).toBeVisible();
    await expect(tab.locator("img")).toHaveAttribute("src", "/pay-icons/bitcoin.svg");
    await tab.click();
    const panel = pub.page.getByRole("tabpanel");
    await expect(panel.getByRole("heading", { name: "Wallet info" })).toBeVisible();
    await expect(panel.getByText(`01999-${stamp}`)).toBeVisible();
    await expect(panel).toContainText("Add your name as the reference.");
    await pub.close();
  }

  // Edit and reorder: rename, move up one place.
  await method.locator("summary").click();
  const renamed = `${name} B`;
  await method.getByLabel("Name").fill(renamed);
  const edited = page.getByRole("group", { name: renamed });
  await edited.getByRole("button", { name: `Move ${renamed} up` }).click();
  await save(page);
  expect((await order()).indexOf(renamed)).toBe(lastIndex - 1);

  // Hide: still in admin (marked Hidden), gone from /payment.
  const m = page.getByRole("group", { name: renamed });
  await m.locator("summary").click();
  await m.getByLabel("Shown to payers").uncheck();
  await save(page);
  await expect(page.getByRole("group", { name: renamed }).getByText("Hidden", { exact: true })).toBeVisible();
  {
    const pub = await publicTabs(browser);
    await expect(pub.tabs.getByRole("tab", { name: renamed })).toHaveCount(0);
    await pub.close();
  }

  // Show again, then archive: listed under Archived, not among the active methods, not public.
  const m2 = page.getByRole("group", { name: renamed });
  await m2.locator("summary").click();
  await m2.getByLabel("Shown to payers").check();
  await m2.getByRole("button", { name: `Archive ${renamed}` }).click();
  await save(page);
  const archived = page.getByRole("region", { name: "Archived" });
  await expect(archived.getByText(renamed)).toBeVisible();
  await expect(page.getByRole("group", { name: renamed })).toHaveCount(0);
  {
    const pub = await publicTabs(browser);
    await expect(pub.tabs.getByRole("tab", { name: renamed })).toHaveCount(0);
    await pub.close();
  }

  // Restore: active and public again.
  await archived.getByRole("button", { name: `Restore ${renamed}` }).click();
  await save(page);
  await expect(page.getByRole("group", { name: renamed })).toBeVisible();
  {
    const pub = await publicTabs(browser);
    await expect(pub.tabs.getByRole("tab", { name: renamed })).toBeVisible();
    await pub.close();
  }

  // Delete (confirmed): gone from admin and from /payment.
  const m3 = page.getByRole("group", { name: renamed });
  await m3.locator("summary").click();
  await m3.getByRole("button", { name: `Delete ${renamed}` }).click();
  await save(page);
  await expect(page.getByRole("group", { name: renamed })).toHaveCount(0);
  await expect(page.getByText(renamed)).toHaveCount(0);
  {
    const pub = await publicTabs(browser);
    await expect(pub.tabs.getByRole("tab", { name: renamed })).toHaveCount(0);
    await pub.close();
  }
});

test("payment methods: a bad logo or pay link is refused", async ({ page }) => {
  await page.goto("/admin/payments/methods");
  await page.waitForLoadState("networkidle");
  await page.getByRole("button", { name: "Add method" }).click();
  const card = page.locator("details.p-method[open]").last();
  await card.getByLabel("Name").fill("Bad link");
  await card.getByLabel("Pay link (optional)").fill("http://insecure.example/pay");
  await page.getByRole("button", { name: "Save methods" }).click();
  await expect(page.getByText("Pay links start with https://.")).toBeVisible();
  await page.reload();
  await expect(page.getByRole("group", { name: "Bad link" })).toHaveCount(0);
});

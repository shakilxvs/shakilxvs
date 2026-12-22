import { expect as base, test, type Page } from "@playwright/test";
import { autoConfirm } from "./support/confirm";

// Whole lifecycles in one test, run beside the rest of the suite: allow for a busy server.
const expect = base.configure({ timeout: 20_000 });
test.describe.configure({ timeout: 120_000 });

// Every content record type shares one lifecycle in the admin: add → edit → archive → restore →
// duplicate → delete, plus list search and bulk actions with undo. One test per type.
type Kind = { name: string; list: string; nameLabel: string; nouns: string; fill?: (page: Page) => Promise<void> };

const KINDS: Kind[] = [
  { name: "case study", list: "/admin/projects", nameLabel: "Title", nouns: "case studies" },
  { name: "service", list: "/admin/services", nameLabel: "Name", nouns: "services" },
  { name: "insight", list: "/admin/posts", nameLabel: "Title", nouns: "insights" },
  { name: "LogBook entry", list: "/admin/log", nameLabel: "Title", nouns: "LogBook entries" },
  { name: "product", list: "/admin/shop/products", nameLabel: "Name", nouns: "products", fill: (page) => page.getByRole("textbox", { name: "Price (BDT)", exact: true }).fill("500") },
  { name: "drop", list: "/admin/shop/drops", nameLabel: "Name", nouns: "drops" },
];

const ID = /\/[0-9a-f-]{36}\?copied=1$/;
const banner = (page: Page) => page.locator(".a-banner");
const nameBox = (page: Page, k: Kind) => page.getByRole("textbox", { name: k.nameLabel, exact: true });

async function createDraft(page: Page, k: Kind, title: string) {
  await page.goto(`${k.list}/new`);
  await nameBox(page, k).fill(title);
  await k.fill?.(page);
  await page.getByRole("button", { name: "Save draft" }).click();
  await expect(page).toHaveURL(new RegExp(`${k.list}/[0-9a-f-]{36}$`));
  return new URL(page.url()).pathname;
}

test.beforeEach(async ({ page }) => {
  await autoConfirm(page);
});

for (const k of KINDS) {
  test(`${k.name}: add, edit, archive, restore, duplicate and delete`, async ({ page }) => {
    const stamp = Date.now().toString(36);
    const title = `Lifecycle ${k.name} ${stamp}`;
    const path = await createDraft(page, k, title);

    // Edit.
    await nameBox(page, k).fill(`${title} edited`);
    await page.getByRole("button", { name: "Save draft" }).click();
    await expect(banner(page).filter({ hasText: "Saved." })).toBeVisible();
    await page.waitForLoadState("networkidle");
    // The rename's refresh remounts the editor: the message must survive it.
    await expect(page.getByRole("heading", { level: 1, name: `${title} edited` })).toBeVisible();
    await expect(banner(page).filter({ hasText: "Saved." })).toBeVisible();
    await page.reload();
    await expect(nameBox(page, k)).toHaveValue(`${title} edited`);

    // Archive, then restore.
    await page.getByRole("button", { name: "Archive" }).click();
    await expect(banner(page).filter({ hasText: "Archived." })).toBeVisible();
    await page.getByRole("button", { name: "Restore to drafts" }).click();
    await expect(banner(page).filter({ hasText: "Restored to drafts." })).toBeVisible();

    // Duplicate opens a draft copy; deleting the copy goes back to the list.
    await page.getByRole("button", { name: "Duplicate" }).click();
    await expect(page).not.toHaveURL(new RegExp(`${path}$`));
    await expect(page).toHaveURL(ID);
    await expect(nameBox(page, k)).toHaveValue(`${title} edited (copy)`);
    await page.getByRole("button", { name: "Delete permanently" }).click();
    await expect(page).toHaveURL(new RegExp(`${k.list}\\?deleted=1$`));
    await expect(page.getByText("Deleted for good.")).toBeVisible();

    // Search finds the original, not the deleted copy.
    await page.getByRole("searchbox", { name: `Search ${k.nouns}` }).fill(stamp);
    await page.getByRole("searchbox", { name: `Search ${k.nouns}` }).press("Enter");
    await expect(page).toHaveURL(new RegExp(`q=${stamp}`));
    const rows = page.getByRole("link", { name: new RegExp(stamp) });
    await expect(rows).toHaveCount(1);
    await expect(rows).toContainText(`${title} edited`);

    // Delete the original from its editor.
    await page.goto(path);
    await page.getByRole("button", { name: "Delete permanently" }).click();
    await expect(page).toHaveURL(new RegExp(`${k.list}\\?deleted=1$`));
    expect((await page.goto(path))?.status()).toBe(404);
  });
}

test("live items can't be deleted until they come off the site", async ({ page }) => {
  const stamp = Date.now().toString(36);
  const k = KINDS[2];
  await createDraft(page, k, `Live insight ${stamp}`);
  await page.getByLabel("Excerpt").fill("A short note.");
  await page.getByLabel("Body").fill("Body text for the live check.");
  await page.getByRole("button", { name: "Publish", exact: true }).click();
  await expect(page.getByRole("button", { name: "Unpublish" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Delete permanently" })).toHaveCount(0);
  await expect(page.getByText("To delete, unpublish or archive it first.")).toBeVisible();

  // The bulk bar refuses too, and says why.
  await page.goto(`${k.list}?q=${stamp}`);
  await page.getByRole("checkbox", { name: `Select Live insight ${stamp}` }).check();
  await page.getByRole("toolbar", { name: "Bulk actions" }).getByRole("button", { name: "Delete" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "is live." })).toContainText("Unpublish or archive it first.");
});

test("bulk archive with undo, then bulk delete", async ({ page }) => {
  const stamp = Date.now().toString(36);
  const k = KINDS[5];
  for (const n of [1, 2]) await createDraft(page, k, `Bulk drop ${stamp} ${n}`);
  await page.goto(`${k.list}?q=${stamp}`);
  await expect(page.getByRole("link", { name: new RegExp(`Bulk drop ${stamp}`) })).toHaveCount(2);

  await page.getByRole("checkbox", { name: "Select all" }).check();
  const bar = page.getByRole("toolbar", { name: "Bulk actions" });
  await expect(bar).toContainText("2 drops selected");
  await bar.getByRole("button", { name: "Archive" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Archived: 2 drops." })).toBeVisible();
  await expect(page.getByRole("row").filter({ hasText: `Bulk drop ${stamp}` }).filter({ hasText: "Archived" })).toHaveCount(2);

  await page.getByRole("button", { name: "Undo" }).click();
  await expect(page.getByText("Undone: 2 drops back as they were.")).toBeVisible();
  await expect(page.getByRole("row").filter({ hasText: `Bulk drop ${stamp}` }).filter({ hasText: "Draft" })).toHaveCount(2);

  await page.getByRole("checkbox", { name: "Select all" }).check();
  await bar.getByRole("button", { name: "Delete" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Deleted 2 drops." })).toBeVisible();
  await expect(page.getByText(`Nothing matches “${stamp}”.`)).toBeVisible();
});

test("role: add, archive, restore, duplicate and delete", async ({ page }) => {
  const stamp = Date.now().toString(36);
  const title = `Lifecycle role ${stamp}`;
  await page.goto("/admin/jobs/new");
  await page.getByRole("textbox", { name: "Job title", exact: true }).fill(title);
  await page.getByLabel("Intro").fill("A role made by the lifecycle test.");
  await page.getByRole("button", { name: "Save draft" }).first().click();
  await expect(page).toHaveURL(/\/admin\/jobs\/[0-9a-f-]{36}/);
  const path = new URL(page.url()).pathname;

  await page.getByRole("textbox", { name: "Job title", exact: true }).fill(`${title} edited`);
  await page.getByRole("button", { name: "Save", exact: true }).first().click();
  await expect(banner(page).filter({ hasText: "Saved." }).first()).toBeVisible();
  // The editor refreshes after a save; let it settle before the next click.
  await page.waitForLoadState("networkidle");

  await page.getByRole("tab", { name: "Publish" }).click();
  const more = page.getByRole("region", { name: "More" });
  await more.getByRole("button", { name: "Archive" }).click();
  await expect(banner(page).filter({ hasText: "Archived." }).first()).toBeVisible();
  await more.getByRole("button", { name: "Restore to drafts" }).click();
  await expect(banner(page).filter({ hasText: "Restored to drafts." }).first()).toBeVisible();

  await more.getByRole("button", { name: "Duplicate" }).click();
  await expect(page).not.toHaveURL(new RegExp(`${path}$`));
  await expect(page.getByRole("textbox", { name: "Job title", exact: true })).toHaveValue(`${title} edited (copy)`);
  await page.getByRole("tab", { name: "Publish" }).click();
  await page.getByRole("region", { name: "More" }).getByRole("button", { name: "Delete permanently" }).click();
  await expect(page).toHaveURL(/\/admin\/jobs\?deleted=1$/);

  await page.goto(`${path}?tab=publish`);
  await page.getByRole("region", { name: "More" }).getByRole("button", { name: "Delete permanently" }).click();
  await expect(page).toHaveURL(/\/admin\/jobs\?deleted=1$/);
  await page.goto(`/admin/jobs?q=${stamp}`);
  await expect(page.getByText(`Nothing matches “${stamp}”.`)).toBeVisible();
});

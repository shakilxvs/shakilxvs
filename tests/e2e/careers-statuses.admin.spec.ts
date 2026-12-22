import { expect, test, type Page } from "@playwright/test";
import { autoConfirm } from "./support/confirm";

// Every hiring status from the Publish tab, seen from the public site: only an open role takes
// applications; paused, under review, filled and closed roles keep their page with a notice and
// no Apply button; past its deadline an open role leaves the list and its page says when it closed.

const ROLE = { title: "Status Check Designer", slug: "status-check-designer" };

test.describe.configure({ mode: "serial" });

/** Visits a public URL until the on-demand refresh after a save shows `text`. */
async function eventually(page: Page, url: string, check: () => Promise<void>) {
  await expect(async () => {
    await page.goto(url);
    await check();
  }).toPass({ timeout: 20_000 });
}

/** Picks a status on the Publish tab and saves; done once the header pill shows `pill`. */
async function setStatus(page: Page, label: string, pill = label) {
  await page.getByRole("tab", { name: "Publish" }).click();
  await page.getByRole("radiogroup", { name: "Status" }).getByRole("radio", { name: new RegExp(`^${label}`) }).check();
  await page.getByRole("button", { name: /^Save/ }).first().click();
  await expect(page.locator(".re-status")).toHaveText(pill);
  await expect(page.getByText(/^Saved\./)).toBeVisible();
}

test("the owner opens a role, then pauses, fills and closes it; the public page follows", async ({ page, browser }) => {
  await autoConfirm(page);
  await page.goto("/admin/jobs/new");
  await page.getByLabel("Job title").fill(ROLE.title);
  await page.getByLabel("Intro").fill("Design the studio's client sites.");
  await page.getByRole("button", { name: "Save and open" }).first().click();
  await expect(page).toHaveURL(/\/admin\/jobs\/[0-9a-f-]{36}\?created=1$/);

  // The Publish tab offers every status.
  await page.getByRole("tab", { name: "Publish" }).click();
  const statuses = page.getByRole("radiogroup", { name: "Status" }).getByRole("radio");
  await expect(statuses).toHaveCount(6);
  for (const name of ["Draft", "Open", "Paused", "Under review", "Filled", "Closed"]) {
    await expect(page.getByRole("radiogroup", { name: "Status" }).getByRole("radio", { name: new RegExp(`^${name}`) })).toBeVisible();
  }

  const visitor = await (await browser.newContext({ storageState: undefined })).newPage();
  await eventually(visitor, `/careers/${ROLE.slug}`, async () => {
    await expect(visitor.getByRole("link", { name: "Apply for this role" })).toBeVisible({ timeout: 1000 });
  });
  // While the role is open its apply page shows the form. This visit also stands in for the role
  // page's prefetch of the Apply link: the status changes below must not leave a stale copy behind.
  await visitor.goto(`/careers/${ROLE.slug}/apply`);
  await expect(visitor.getByRole("form", { name: `Apply for ${ROLE.title}` })).toBeVisible();

  await setStatus(page, "Paused");
  await eventually(visitor, `/careers/${ROLE.slug}`, async () => {
    await expect(visitor.getByText("Hiring for this role is paused for now.").first()).toBeVisible({ timeout: 1000 });
  });
  await expect(visitor.getByRole("heading", { level: 1, name: ROLE.title })).toBeVisible();
  await expect(visitor.getByRole("link", { name: /Apply/ })).toHaveCount(0);
  await expect(visitor.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
  // The apply link from an old bookmark lands on the role page with its notice.
  await visitor.goto(`/careers/${ROLE.slug}/apply`);
  await expect(visitor).toHaveURL(new RegExp(`/careers/${ROLE.slug}$`));
  await visitor.goto("/careers");
  await expect(visitor.getByRole("link", { name: ROLE.title })).toHaveCount(0);

  await setStatus(page, "Under review");
  await eventually(visitor, `/careers/${ROLE.slug}`, async () => {
    await expect(visitor.getByText("Applications for this role are closed while we review the ones we have.").first()).toBeVisible({ timeout: 1000 });
  });

  await setStatus(page, "Filled");
  await eventually(visitor, `/careers/${ROLE.slug}`, async () => {
    await expect(visitor.getByText("This role has been filled.").first()).toBeVisible({ timeout: 1000 });
  });
  await expect(visitor.getByRole("link", { name: "See open roles" }).first()).toHaveAttribute("href", "/careers");

  await setStatus(page, "Closed");
  await eventually(visitor, `/careers/${ROLE.slug}`, async () => {
    await expect(visitor.getByText("This role is no longer taking applications.").first()).toBeVisible({ timeout: 1000 });
  });

  // Draft takes the page down altogether.
  await setStatus(page, "Draft");
  await expect(async () => {
    const res = await visitor.goto(`/careers/${ROLE.slug}`);
    expect(res?.status()).toBe(404);
  }).toPass({ timeout: 20_000 });
});

test("past its deadline an open role leaves the list, says when it closed, and refuses applications", async ({ page, browser }) => {
  await autoConfirm(page);
  await page.goto("/admin/jobs?view=draft");
  await page.getByRole("link", { name: ROLE.title, exact: true }).click();
  await page.getByRole("tab", { name: "Details" }).click();
  // A role posted in January whose deadline has gone by (the closing date may not be before the posting date).
  await page.getByLabel("Posted on").fill("2026-01-02");
  await page.getByLabel("Application deadline").fill("2026-01-15");
  await setStatus(page, "Open", "Deadline passed");

  const visitor = await (await browser.newContext({ storageState: undefined })).newPage();
  await eventually(visitor, `/careers/${ROLE.slug}`, async () => {
    await expect(visitor.getByText("Applications for this role closed on 15 Jan 2026.").first()).toBeVisible({ timeout: 1000 });
  });
  await expect(visitor.getByRole("link", { name: /^Apply/ })).toHaveCount(0);
  await visitor.goto(`/careers/${ROLE.slug}/apply`);
  await expect(visitor).toHaveURL(new RegExp(`/careers/${ROLE.slug}$`));
  await visitor.goto("/careers");
  await expect(visitor.getByRole("link", { name: ROLE.title })).toHaveCount(0);

  // In the console it counts as closed, not live.
  await page.goto("/admin/jobs?view=closed");
  await expect(page.getByRole("link", { name: ROLE.title, exact: true })).toBeVisible();
  await page.goto("/admin/jobs?view=live");
  await expect(page.getByRole("link", { name: ROLE.title, exact: true })).toHaveCount(0);
});

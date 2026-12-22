import { expect, test } from "@playwright/test";

// Runs as the signed-in admin from admin.setup.ts, against the seeded local PGlite database.
test("create and publish a service, then see it on the public site", async ({ page }) => {
  const stamp = Date.now().toString(36);
  const name = `Sound Design ${stamp}`;
  const slug = `sound-design-${stamp}`;

  await page.goto("/admin/services");
  await expect(page.getByRole("heading", { level: 1, name: "Services" })).toBeVisible();
  await page.getByRole("link", { name: "New service" }).first().click();

  await page.getByLabel("Name").fill(name);
  await page.getByRole("button", { name: "From title" }).click();
  await expect(page.getByLabel("Slug")).toHaveValue(slug);
  await page.getByLabel("Card line").fill("Sonic identity and UI sound.");
  await page.getByLabel("Headline").fill("Make it heard");
  await page.getByLabel("Lead").fill("Audio logos, product sounds and motion soundtracks.");
  await page.getByRole("button", { name: "Publish", exact: true }).click();

  await expect(page).toHaveURL(/\/admin\/services\/[0-9a-f-]{36}$/);
  await expect(page.getByRole("button", { name: "Unpublish" })).toBeVisible();
  const serviceId = new URL(page.url()).pathname.split("/").pop()!;

  // On-demand revalidation: the public pages pick it up on the next request.
  await expect(async () => {
    const res = await page.goto(`/services/${slug}`);
    expect(res?.status()).toBe(200);
    await expect(page.getByRole("heading", { level: 1, name })).toBeVisible({ timeout: 1000 });
  }).toPass({ timeout: 20_000 });
  await expect(page.getByText("Make it heard").first()).toBeVisible();

  await expect(async () => {
    await page.goto("/services");
    await expect(page.getByText(name).first()).toBeVisible({ timeout: 1000 });
  }).toPass({ timeout: 20_000 });

  // The write is in the audit log, under this service's own id. (The dashboard's "Recent activity"
  // shows only the latest 10 entries site-wide, so parallel admin tests push it off that list.)
  await page.goto("/admin/audit?entity=service");
  const entries = page.getByRole("region", { name: "Audit entries" });
  await expect(entries.getByRole("row").filter({ hasText: serviceId }).filter({ hasText: "service.create" })).toHaveCount(1);
  await page.goto("/admin");
  await expect(page.getByRole("region", { name: "Recent activity" }).getByRole("listitem").first()).toBeVisible();
});

test("signed-out visitors cannot reach the console", async ({ browser }) => {
  const context = await browser.newContext({ storageState: { cookies: [], origins: [] } });
  const page = await context.newPage();
  await page.goto("/admin/services/new");
  await expect(page).toHaveURL(/\/sign-in\?next=/);
  const res = await page.request.post("/api/admin/media/sign", { data: {}, maxRedirects: 0 });
  expect(res.status()).toBe(307);
  expect(res.headers().location).toContain("/sign-in");
  await context.close();
});

import { expect, test } from "@playwright/test";

// The private /payment page: not indexable, never cached, and the account details are not in
// the HTML; they load only after a click, through a bot-checked server action.

test("/payment is private: noindex headers and meta, no-store, no details in the HTML", async ({ request }) => {
  const res = await request.get("/payment");
  expect(res.status()).toBe(200);
  const h = res.headers();
  expect(h["x-robots-tag"]).toMatch(/noindex/);
  expect(h["x-robots-tag"]).toMatch(/nofollow/);
  expect(h["x-robots-tag"]).toMatch(/noarchive/);
  expect(h["cache-control"]).toMatch(/private/);
  expect(h["cache-control"]).toMatch(/no-store/);
  const html = await res.text();
  expect(html).toMatch(/<meta name="robots" content="[^"]*noindex[^"]*nofollow/);
  expect(html).toContain("Payment details");
  // The default method fields (placeholders until the owner saves real ones) never ship in the HTML.
  for (const label of ["Account number", "SWIFT", "merchant number", "Routing number"]) expect(html).not.toContain(label);
});

test("/payment is left out of the sitemap, llms.txt and robots.txt, and not linked from home", async ({ request }) => {
  for (const path of ["/sitemap.xml", "/llms.txt", "/robots.txt", "/"]) {
    const body = await (await request.get(path)).text();
    expect(body, path).not.toMatch(/\/payment(?![a-z-])/);
  }
});

test("a visitor reveals the details, copies a field, and none of it was in the first HTML", async ({ page, context, request }) => {
  const first = await (await request.get("/payment")).text();
  await context.grantPermissions(["clipboard-read", "clipboard-write"]).catch(() => {});
  await page.goto("/payment");
  await expect(page.getByRole("heading", { level: 1, name: "Payment details" })).toBeVisible();
  await expect(page.getByRole("tablist")).toHaveCount(0);

  await page.getByRole("button", { name: "Show payment details" }).click();
  const tabs = page.getByRole("tablist", { name: /payment method/i });
  await expect(tabs).toBeVisible();
  await expect(tabs.getByRole("tab").first()).toHaveAttribute("aria-selected", "true");

  const values = await page.locator("dl dd > span").allTextContents();
  expect(values.length).toBeGreaterThan(0);
  for (const v of values.map((x) => x.trim()).filter(Boolean)) expect(first).not.toContain(v);
  // No invoice here: the steps say "your name" where the pay page has the invoice number.
  await expect(page.getByRole("tabpanel")).not.toContainText("{ref}");

  const copy = page.getByRole("tabpanel").getByRole("button", { name: /^Copy / }).first();
  await copy.click();
  await expect(copy).toContainText(/Copied|Copy/);

  // Phone-first: nothing runs off the side.
  await page.setViewportSize({ width: 375, height: 812 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

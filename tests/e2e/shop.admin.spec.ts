import { expect, test, type Page } from "@playwright/test";

// The whole shop, end to end, as the signed-in admin plus a shopper (same browser, no cart cookie):
// open the shop → browse → add to cart → COD checkout → admin confirms, packs, ships → the
// tracker shows Shipped. Then close it again and check that no shop link is left anywhere.
test.describe.configure({ mode: "serial" });

const shopLinks = async (page: Page) =>
  page.locator('footer a[href*="/shop"]').evaluateAll((els) => els.map((e) => (e as HTMLAnchorElement).getAttribute("href")));

let trackerUrl = "";
let ref = "";

test("open the shop from the admin", async ({ page }) => {
  await page.goto("/admin/shop");
  await expect(page.getByRole("heading", { level: 1, name: "Shop" })).toBeVisible();
  // Always write the switch here (closing first on a retry), so the cache is cleared afresh.
  const close = page.getByRole("button", { name: "Close the shop" });
  if (await close.isVisible()) {
    page.once("dialog", (d) => void d.accept());
    await close.click();
    await expect(page.getByRole("button", { name: "Open the shop" })).toBeVisible();
  }
  await page.getByRole("button", { name: "Open the shop" }).click();
  await expect(page.getByText("The shop is open.").first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Close the shop" })).toBeVisible();

  // The footer links it (and only the footer).
  await expect(async () => {
    await page.goto("/about");
    expect(await shopLinks(page)).toEqual(["/shop"]);
  }).toPass({ timeout: 20_000 });
  await expect(page.locator('header a[href*="/shop"]')).toHaveCount(0);
});

test("a shopper browses, adds to cart and checks out with cash on delivery", async ({ page }) => {
  await expect(async () => {
    await page.goto("/shop");
    await expect(page.getByRole("heading", { level: 1, name: /released in small Drops/ })).toBeVisible({ timeout: 1000 });
  }).toPass({ timeout: 20_000 });

  // Filter by type: digital hides the tee.
  await page.getByRole("group", { name: "Filter by type" }).getByRole("button", { name: "Digital" }).click();
  await expect(page.getByRole("link", { name: /Studio Tee/ })).toBeHidden();
  await page.getByRole("group", { name: "Filter by type" }).getByRole("button", { name: "All" }).click();

  await page.getByRole("link", { name: /Studio Tee/ }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Studio Tee" })).toBeVisible();
  await page.getByRole("group", { name: "Size" }).getByRole("button", { name: "M", exact: true }).click();
  await expect(page.getByText(/^(In stock|Only \d+ left)$/)).toBeVisible();
  await page.getByRole("button", { name: "Add to cart" }).click();
  await expect(page.getByRole("link", { name: /Cart, 1 item/ })).toBeVisible();

  await page.getByRole("link", { name: "View cart" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Cart" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Studio Tee" })).toBeVisible();
  await page.getByRole("link", { name: "Checkout" }).click();

  await expect(page.getByRole("heading", { level: 1, name: "Checkout" })).toBeVisible();
  await page.getByLabel("Full name").fill("Ayesha Rahman");
  await page.getByLabel("Phone").fill("01700 000000");
  await page.getByLabel("Email").fill("ayesha@example.com");
  await page.getByLabel("Street address").fill("House 1, Road 2");
  await page.getByLabel("City").fill("Dhaka");
  await page.getByRole("radio", { name: /Inside Dhaka/ }).check();
  await expect(page.getByText("Cash on delivery").first()).toBeVisible();
  await page.getByRole("button", { name: "Place order" }).click();

  await expect(page).toHaveURL(/\/shop\/orders\/SX-[0-9A-Z]{8}\?t=/);
  await expect(page.getByRole("heading", { level: 1, name: "Thanks, Ayesha. Your order is in." })).toBeVisible();
  ref = /SX-[0-9A-Z]{8}/.exec(page.url())![0];
  trackerUrl = page.url().replace("&new=1", "");
  // The cart is emptied once the order is in.
  await expect(page.getByRole("link", { name: "Cart, empty" })).toBeVisible();
});

test("the admin confirms, packs and ships; the tracker shows Shipped", async ({ page }) => {
  expect(ref).not.toBe("");
  await page.goto("/admin/shop/orders");
  await page.getByRole("link", { name: ref }).click();
  await expect(page.getByRole("heading", { level: 1, name: `Order ${ref}` })).toBeVisible();

  for (const [button, done] of [
    ["Confirm order", "confirmed"],
    ["Mark packed", "packed"],
    ["Mark shipped", "shipped"],
  ] as const) {
    await page.getByRole("button", { name: button }).click();
    await expect(page.getByText(`Order moved to ${done}.`)).toBeVisible();
  }
  await expect(page.getByRole("button", { name: "Mark delivered" })).toBeVisible();

  await page.goto(trackerUrl);
  await expect(page.getByRole("heading", { level: 1, name: "Shipped" })).toBeVisible();
  await expect(page.getByRole("list", { name: "Order progress" }).locator('[aria-current="step"]')).toHaveText("Shipped");
});

test("closing the shop removes every link and quiets its pages", async ({ page }) => {
  page.on("dialog", (d) => void d.accept());
  await page.goto("/admin/shop");
  await page.getByRole("button", { name: "Close the shop" }).click();
  await expect(page.getByRole("button", { name: "Open the shop" })).toBeVisible();

  await expect(async () => {
    await page.goto("/about");
    expect(await shopLinks(page)).toEqual([]);
  }).toPass({ timeout: 20_000 });

  await expect(async () => {
    // Exact shop paths only: a project slug may contain "shop" (e.g. /work/…-shopify-store).
    const sitemap = await (await page.request.get("/sitemap.xml")).text();
    expect(sitemap).not.toMatch(/\/shop(\/|<)/);
    const llms = await (await page.request.get("/llms.txt")).text();
    expect(llms).not.toMatch(/\/shop(\/|\)|\s|$)/m);
    expect(llms).not.toContain("## Shop");
  }).toPass({ timeout: 20_000 });

  await page.goto("/shop/sample-studio-tee");
  await expect(page.getByRole("heading", { level: 1, name: "Opening soon." })).toBeVisible();
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
  await expect(page.getByText("Studio Tee")).toHaveCount(0);
});

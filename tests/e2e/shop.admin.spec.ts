import { expect, test, type Page } from "@playwright/test";
import { autoConfirm } from "./support/confirm";

// The whole shop, end to end, as the signed-in admin plus a shopper (same browser, no cart cookie):
// open the shop → browse → pick a quantity → add to cart → COD checkout → a second shopper does the
// same on a 390px phone (no sideways scroll on any step) → admin confirms (stock goes down), packs,
// ships, delivers, and the buyer is emailed at each step → the tracker shows Delivered. Then close
// it again and check that no shop link is left anywhere.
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
    await autoConfirm(page);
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
  // Sizes read in wearing order, whatever order they were added in.
  await expect(page.getByRole("group", { name: "Size" }).getByRole("button")).toHaveText(["S", "M", "L", /XL/]);
  await page.getByRole("group", { name: "Size" }).getByRole("button", { name: "M", exact: true }).click();
  await expect(page.getByText("Only 3 left")).toBeVisible();

  // The quantity stepper stops at the stock (3 of M), by button and by keyboard.
  const qty = page.getByRole("spinbutton", { name: "Quantity" });
  await expect(qty).toHaveValue("1");
  await page.getByRole("button", { name: "One more" }).click();
  await page.getByRole("button", { name: "One more" }).click();
  await expect(qty).toHaveValue("3");
  await expect(page.getByRole("button", { name: "One more" })).toHaveAttribute("aria-disabled", "true");
  await expect(page.getByText("3 is the most you can order.")).toBeVisible();
  await qty.press("ArrowDown");
  await expect(qty).toHaveValue("2");
  await page.getByRole("button", { name: "Add to cart" }).click();
  await expect(page.getByRole("link", { name: /Cart, 2 items/ })).toBeVisible();

  await page.getByRole("link", { name: "View cart" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Cart" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Studio Tee" })).toBeVisible();
  // The cart stepper also stops at the stock, then goes back to 2 for the order.
  const line = page.getByRole("spinbutton", { name: "Quantity of Studio Tee" });
  await expect(line).toHaveValue("2");
  await page.getByRole("button", { name: "One more" }).click();
  await expect(line).toHaveValue("3");
  await expect(page.getByRole("button", { name: "One more" })).toHaveAttribute("aria-disabled", "true");
  await page.getByRole("button", { name: "One less" }).click();
  await expect(line).toHaveValue("2");
  await expect(page.getByText("৳2,400").first()).toBeVisible();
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

test("on a 390px phone a new shopper checks out to the confirmation, with no sideways scroll", async ({ browser }, testInfo) => {
  // A fresh shopper (no admin session) on an iPhone-sized touch screen.
  const phone = await browser.newContext({
    baseURL: testInfo.project.use.baseURL,
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });
  const page = await phone.newPage();
  const noSidewaysScroll = async (where: string) => {
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow, `no sideways scroll on ${where}`).toBeLessThanOrEqual(0);
  };

  await page.goto("/shop/everyday-runner");
  await expect(page.getByRole("heading", { level: 1, name: "Everyday Runner" })).toBeVisible();
  // Number sizes read low to high.
  await expect(page.getByRole("group", { name: "Size" }).getByRole("button")).toHaveText(["41", "42", "43"]);
  await page.getByRole("group", { name: "Size" }).getByRole("button", { name: "42", exact: true }).click();
  // The stepper sits beside Add to cart at the same height.
  const stepper = page.getByRole("group").filter({ has: page.getByRole("spinbutton", { name: "Quantity" }) });
  const add = page.getByRole("button", { name: "Add to cart" });
  const [s, a] = [await stepper.boundingBox(), await add.boundingBox()];
  expect(Math.abs(s!.height - a!.height), "stepper and Add to cart match").toBeLessThanOrEqual(1);
  expect(Math.abs(s!.y - a!.y), "stepper and Add to cart share a row").toBeLessThanOrEqual(1);
  await noSidewaysScroll("the product page");
  await add.click();
  await expect(page.getByRole("link", { name: "Cart, 1 item" })).toBeVisible();

  await page.goto("/shop/cart");
  await expect(page.getByRole("spinbutton", { name: "Quantity of Everyday Runner" })).toHaveValue("1");
  await expect(page.getByText("৳4,800").first()).toBeVisible();
  await noSidewaysScroll("the cart");
  await page.getByRole("link", { name: "Checkout" }).click();

  await expect(page.getByRole("heading", { level: 1, name: "Checkout" })).toBeVisible();
  await page.getByLabel("Full name").fill("Rafi Hossain");
  await page.getByLabel("Phone").fill("01800 000000");
  await page.getByLabel("Email").fill("rafi@example.com");
  await page.getByLabel("Street address").fill("Station Road 5");
  await page.getByLabel("City").fill("Chattogram");
  await page.getByRole("radio", { name: /Outside Dhaka/ }).check();
  await expect(page.getByText("৳4,930").first()).toBeVisible();
  await noSidewaysScroll("checkout");
  await page.getByRole("button", { name: "Place order" }).click();

  await expect(page).toHaveURL(/\/shop\/orders\/SX-[0-9A-Z]{8}\?t=/);
  await expect(page.getByRole("heading", { level: 1, name: "Thanks, Rafi. Your order is in." })).toBeVisible();
  await expect(page.getByRole("link", { name: "Cart, empty" })).toBeVisible();
  await noSidewaysScroll("the order confirmation");
  await phone.close();
});

test("the admin confirms (stock goes down), packs, ships and delivers; the buyer is emailed at each step", async ({ page }) => {
  expect(ref).not.toBe("");
  await page.goto("/admin/shop/orders");
  await page.getByRole("link", { name: ref }).click();
  await expect(page.getByRole("heading", { level: 1, name: `Order ${ref}` })).toBeVisible();

  const step = async (button: string, done: string) => {
    await page.getByRole("button", { name: button }).click();
    await expect(page.getByText(`Order moved to ${done}.`)).toBeVisible();
  };
  await step("Confirm order", "confirmed");
  // Confirming takes the 2 tees out of stock: 3 of M → 1.
  await expect(async () => {
    const shopper = await page.context().newPage();
    await shopper.goto("/shop/studio-tee");
    await shopper.getByRole("group", { name: "Size" }).getByRole("button", { name: "M", exact: true }).click();
    await expect(shopper.getByText("Only 1 left")).toBeVisible({ timeout: 1000 });
    await shopper.close();
  }).toPass({ timeout: 20_000 });

  await step("Mark packed", "packed");
  await step("Mark shipped", "shipped");
  await page.goto(trackerUrl);
  await expect(page.getByRole("heading", { level: 1, name: "Shipped" })).toBeVisible();
  await expect(page.getByRole("list", { name: "Order progress" }).locator('[aria-current="step"]')).toHaveText("Shipped");

  await page.goBack();
  await step("Mark delivered", "delivered");
  // The buyer was emailed when the order came in and at each step (sent after the response).
  await expect(async () => {
    await page.reload();
    for (const line of ["Emailed the order confirmation.", "Emailed: confirmed.", "Emailed: shipped.", "Emailed: delivered."]) {
      await expect(page.getByText(line).first()).toBeVisible({ timeout: 1000 });
    }
  }).toPass({ timeout: 20_000 });

  await page.goto(trackerUrl);
  await expect(page.getByRole("heading", { level: 1, name: "Delivered" })).toBeVisible();
});

test("closing the shop removes every link and quiets its pages", async ({ page }) => {
  await autoConfirm(page);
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

  await page.goto("/shop/studio-tee");
  await expect(page.getByRole("heading", { level: 1, name: "Opening soon." })).toBeVisible();
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
  await expect(page.getByText("Studio Tee")).toHaveCount(0);
});

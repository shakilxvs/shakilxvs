import { expect, test, type Page } from "@playwright/test";

// The contact routes: the picker on /contact, one short form per route (the brief stays for
// projects), and submissions landing in admin Inquiries with their own type. Runs in the admin
// project so the same browser can check the inbox afterwards.

const SHORT = [
  { slug: "general", label: "General inquiry", title: "Send us a message", field: "Subject, optional" },
  { slug: "partnership", label: "Business partnership", title: "Propose a partnership", field: "Kind of partnership" },
  { slug: "consultation", label: "Technical consultation", title: "Book a technical consultation", field: "Topic" },
  { slug: "client-support", label: "Client support", title: "Ask for client support", field: "Reference, optional" },
  { slug: "project-support", label: "Existing project support", title: "Get help with a live project", field: "Website or app address" },
] as const;

const picker = (page: Page) => page.getByRole("navigation", { name: "What can we help with?" });

test("the picker opens each route's own form, and the brief stays on /contact", async ({ page }) => {
  await page.goto("/contact");
  await expect(picker(page).getByRole("link")).toHaveCount(6);
  await expect(picker(page).getByRole("link", { name: "Start a project" })).toHaveAttribute("aria-current", "page");
  await expect(page.getByRole("button", { name: "Continue" })).toBeVisible();

  for (const r of SHORT) {
    await picker(page).getByRole("link", { name: r.label }).click();
    await expect(page).toHaveURL(new RegExp(`/contact/${r.slug}$`));
    await expect(page.getByRole("heading", { level: 2, name: r.title })).toBeVisible();
    await expect(picker(page).getByRole("link", { name: r.label })).toHaveAttribute("aria-current", "page");
    await expect(page.getByLabel(r.field)).toBeVisible();
    await expect(page.getByLabel("Name", { exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: /^Send (message|support request)$/ })).toBeVisible();
  }

  // Back to the brief.
  await picker(page).getByRole("link", { name: "Start a project" }).click();
  await expect(page).toHaveURL(/\/contact$/);
  await expect(page.getByRole("button", { name: "Continue" })).toBeVisible();
});

test("deep links open a route directly", async ({ page }) => {
  await page.goto("/contact?type=partnership");
  await expect(page).toHaveURL(/\/contact\/partnership$/);
  await expect(page.getByRole("heading", { level: 2, name: "Propose a partnership" })).toBeVisible();

  await page.goto("/contact?type=client_support");
  await expect(page).toHaveURL(/\/contact\/client-support$/);

  const res = await page.goto("/contact/project-support");
  expect(res?.status()).toBe(200);
  await expect(page.getByRole("heading", { level: 2, name: "Get help with a live project" })).toBeVisible();
  expect((await page.request.get("/contact/not-a-route")).status()).toBe(404);
});

test("the short form checks fields before sending", async ({ page }) => {
  await page.goto("/contact/project-support");
  await page.getByRole("button", { name: "Send support request" }).click();
  await expect(page.locator("#contact-err")).toHaveText("Please check the highlighted fields.");
  await expect(page.getByLabel("Name", { exact: true })).toHaveAttribute("aria-invalid", "true");
  await expect(page.getByLabel("Website or app address")).toHaveAttribute("aria-invalid", "true");
  await expect(page.getByLabel("Name", { exact: true })).toBeFocused();
});

async function fillShared(page: Page, name: string, email: string, message: string) {
  await page.getByLabel("Name", { exact: true }).fill(name);
  await page.getByLabel("Email", { exact: true }).fill(email);
  await page.getByLabel("Company, optional", { exact: true }).fill("Northwind");
  await page.getByRole("textbox", { name: /^(What|How)/ }).fill(message);
  await page.getByRole("checkbox", { name: /^I agree to the privacy notice/ }).check();
}

async function sentRef(page: Page, first: string): Promise<string> {
  await expect(page.getByRole("heading", { level: 2, name: new RegExp(first) })).toBeVisible();
  const ref = (await page.locator("strong").filter({ hasText: /^CO-/ }).first().textContent())?.trim() ?? "";
  expect(ref).toMatch(/^CO-[0-9A-F]{8}$/);
  return ref;
}

async function openInInbox(page: Page, type: string, name: string, ref: string) {
  await page.goto(`/admin/inquiries?type=${type}&q=${encodeURIComponent(ref)}`);
  await expect(page.getByRole("combobox", { name: "Inquiry type" })).toHaveValue(type);
  const row = page.getByRole("row").filter({ hasText: ref });
  await expect(row).toHaveCount(1);
  await row.getByRole("link", { name }).click();
  await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
}

test("a partnership and an existing project support request reach admin Inquiries with their types", async ({ page }) => {
  const stamp = Date.now().toString(36);

  // Partnership.
  const p = { name: `Partner ${stamp}`, email: `partner-${stamp}@example.com` };
  await page.goto("/contact/partnership");
  await fillShared(page, p.name, p.email, "We run a design studio and need a build partner for Shopify stores.");
  await page.getByLabel("Kind of partnership").selectOption("Referral");
  await page.getByLabel("Company website, optional").fill("northwind.example");
  await page.getByRole("button", { name: "Send message" }).click();
  const pRef = await sentRef(page, "Partner");

  await openInInbox(page, "partnership", p.name, pRef);
  const contact = page.getByRole("complementary", { name: "Contact" });
  await expect(contact.locator("[data-inquiry-type]")).toHaveText("Business partnership");
  await expect(page.getByRole("heading", { name: "Details" })).toBeVisible();
  await expect(page.getByText("https://northwind.example/")).toBeVisible();
  await expect(page.getByText("We run a design studio")).toBeVisible();

  // Existing project support.
  const s = { name: `Support ${stamp}`, email: `support-${stamp}@example.com` };
  await page.goto("/contact/project-support");
  await fillShared(page, s.name, s.email, "The checkout page shows an error after the last update.");
  await page.getByLabel("Website or app address").fill("https://shop.example.com");
  await page.getByLabel("Urgency").selectOption("Urgent");
  await page.getByRole("button", { name: "Send support request" }).click();
  const sRef = await sentRef(page, "Support");

  await openInInbox(page, "project_support", s.name, sRef);
  await expect(page.getByRole("complementary", { name: "Contact" }).locator("[data-inquiry-type]")).toHaveText("Existing project support");
  await expect(page.getByText("Urgent", { exact: true })).toBeVisible();

  // The type filter keeps the routes apart.
  await page.goto(`/admin/inquiries?type=partnership&q=${encodeURIComponent(sRef)}`);
  await expect(page.getByRole("row").filter({ hasText: sRef })).toHaveCount(0);
  await page.goto(`/admin/inquiries?q=${encodeURIComponent(stamp)}`);
  await expect(page.getByRole("row").filter({ hasText: stamp })).toHaveCount(2);
  await expect(page.getByRole("cell", { name: "Business partnership" })).toBeVisible();
  await expect(page.getByRole("cell", { name: "Existing project support" })).toBeVisible();
});

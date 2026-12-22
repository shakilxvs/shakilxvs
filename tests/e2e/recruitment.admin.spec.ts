import { createHash } from "node:crypto";
import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import { E2E_CLOUDINARY } from "./support/admin";

// Phase 6 end to end, on the local PGlite database:
// build a form → attach it to a role → apply with a CV → move to Hired → team invite →
// accept it → fill in the profile → approve → the profile is live on /team.
// Cloudinary is never called: the browser's upload request is answered here, signed with
// the fake secret the e2e server runs with.

const ROLE = { slug: "motion-designer", title: "Motion Designer" };
const APPLICANT = { name: "Tanvir Hasan", email: "tanvir.e2e@example.com" };
const HANDLE = "tanvir-e2e";

test.describe.configure({ mode: "serial" });

/** Stands in for Cloudinary's upload API: echoes the signed public id with a valid response signature. */
async function fakeCloudinary(page: Page) {
  await page.route("https://api.cloudinary.com/**", async (route) => {
    const body = route.request().postData() ?? "";
    const publicId = /name="public_id"\r\n\r\n([^\r]+)\r\n/.exec(body)?.[1] ?? "";
    const version = 1766400000;
    const signature = createHash("sha1").update(`public_id=${publicId}&version=${version}${E2E_CLOUDINARY.apiSecret}`).digest("hex");
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      headers: { "access-control-allow-origin": "*" },
      body: JSON.stringify({ public_id: publicId, version, signature, resource_type: "raw", format: "pdf", bytes: 2048, type: "authenticated" }),
    });
  });
}

let inviteUrl = "";
let applicationUrl = "";

test("build a form and attach it to a role", async ({ page }) => {
  await page.goto("/admin/forms/new");
  await page.getByLabel("Name", { exact: true }).fill("Motion roles");
  // Starts from the default questions; add a required single choice.
  await page.getByRole("button", { name: "Add a question" }).click();
  const q = page.getByRole("listitem", { name: "Question 4" });
  await q.getByLabel("Question", { exact: true }).fill("Main tool");
  await q.getByLabel("Answer type", { exact: true }).selectOption("select");
  await q.getByLabel("Choices", { exact: true }).fill("After Effects\nRive\nBlender");
  await q.getByLabel("Required", { exact: true }).check();
  await page.getByRole("button", { name: "Create form" }).click();
  await expect(page).toHaveURL(/\/admin\/forms\/[0-9a-f-]{36}$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Motion roles");

  await page.goto("/admin/jobs");
  await page.getByRole("link", { name: ROLE.title }).click();
  await page.getByRole("combobox", { name: "Application form" }).selectOption({ label: "Motion roles" });
  await page.getByRole("button", { name: "Save and update site" }).click();
  await expect(async () => {
    await page.reload();
    await expect(page.getByRole("combobox", { name: "Application form" })).toHaveValue(/^[0-9a-f-]{36}$/, { timeout: 1000 });
  }).toPass({ timeout: 15_000 });
});

test("apply with a CV and the role's questions", async ({ browser }) => {
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  await fakeCloudinary(page);
  // On-demand revalidation: the apply page picks up the attached form on a following request.
  await expect(async () => {
    await page.goto(`/careers/${ROLE.slug}/apply`);
    await expect(page.getByText("Main tool")).toBeVisible({ timeout: 1000 });
  }).toPass({ timeout: 20_000 });
  const form = page.getByRole("form", { name: `Apply for ${ROLE.title}` });
  await form.getByLabel("Full name").fill(APPLICANT.name);
  await form.getByLabel("Email").fill(APPLICANT.email);
  await form.getByLabel("CV", { exact: true }).setInputFiles({ name: "tanvir-cv.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4\n% e2e test CV\n") });
  await expect(form.getByText("tanvir-cv.pdf uploaded")).toBeVisible();
  await form.getByLabel("Portfolio, GitHub or LinkedIn").fill("https://example.com/tanvir");
  await form.getByRole("radio", { name: "Rive" }).check();
  await form.getByRole("checkbox", { name: /I agree that shakilxvs may store my application/ }).check();
  await form.getByRole("button", { name: "Send application" }).click();
  await expect(page.getByText("Application received.")).toBeVisible();
  await expect(page.getByText(/Reference AP-[0-9A-F]{8}/)).toBeVisible();
  await ctx.close();
});

test("review, open the private CV and move to Hired", async ({ page }) => {
  await page.goto("/admin/applications");
  await page.getByRole("link", { name: APPLICANT.name }).click();
  await expect(page).toHaveURL(/\/admin\/applications\/[0-9a-f-]{36}$/);
  applicationUrl = page.url();
  await expect(page.getByText("Rive")).toBeVisible();

  // The CV opens through our route: admin check, audit, then a 5-minute signed Cloudinary link.
  const href = await page.getByRole("link", { name: "tanvir-cv.pdf" }).getAttribute("href");
  const res = await page.request.get(href!, { maxRedirects: 0 });
  expect(res.status()).toBe(303);
  const location = new URL(res.headers().location);
  expect(location.hostname).toBe("api.cloudinary.com");
  expect(location.searchParams.get("type")).toBe("authenticated");
  expect(location.searchParams.get("expires_at")).toMatch(/^\d+$/);

  const stage = page.getByRole("complementary", { name: "Stage" });
  await stage.getByRole("button", { name: "Offer", exact: true }).click();
  await expect(page.getByText("Moved to Offer.")).toBeVisible();
  await page.getByRole("complementary", { name: "Stage" }).getByRole("button", { name: "Hired", exact: true }).click();
  await expect(page.getByText("Moved to Hired.")).toBeVisible();

  await page.getByRole("button", { name: "Send team invite" }).click();
  const banner = page.getByText(/Single-use link, valid 72 hours:/);
  await expect(banner).toBeVisible();
  inviteUrl = /(https?:\/\/\S+\/join\?token=[A-Za-z0-9_-]{43})/.exec((await banner.textContent()) ?? "")?.[1] ?? "";
  expect(inviteUrl).not.toBe("");
});

async function joinAs(ctx: BrowserContext) {
  const page = await ctx.newPage();
  await page.goto(new URL(inviteUrl).pathname + new URL(inviteUrl).search);
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Welcome, Tanvir");
  await page.getByLabel("Password", { exact: true }).fill("tanvir-e2e-password");
  await page.getByLabel("Type it again").fill("tanvir-e2e-password");
  await page.getByRole("button", { name: "Join the team" }).click();
  await expect(page).toHaveURL(/\/hub\/profile/);
  return page;
}

test("accept the invite, fill in the profile and send it for approval", async ({ browser }) => {
  const ctx = await browser.newContext();
  const page = await joinAs(ctx);
  await page.getByLabel("Handle").fill(HANDLE);
  await page.getByLabel("Location").fill("Dhaka, Bangladesh");
  await page.getByLabel("Short bio").fill("Motion designer. I make interfaces feel alive without getting in the way.");
  await page.getByLabel("Skills").fill("After Effects\nRive\nLottie");
  await page.getByLabel("Link 1 label").fill("Dribbble");
  await page.getByLabel("Link 1 address").fill("https://dribbble.com/example");
  await page.getByRole("radio", { name: /^Public/ }).check();
  await page.getByRole("button", { name: "Send for approval" }).click();
  await expect(page.getByText("Sent for approval.")).toBeVisible();

  // Nothing is public before approval.
  const before = await page.request.get(`/team/${HANDLE}`);
  expect(before.status()).toBe(404);

  // The link was single-use.
  const again = await (await browser.newContext()).newPage();
  await again.goto(new URL(inviteUrl).pathname + new URL(inviteUrl).search);
  await expect(again.getByText("This invite has already been used.")).toBeVisible();

  await page.goto("/hub");
  await expect(page.getByRole("heading", { level: 1 })).toContainText(", Tanvir.");
  await expect(page.getByText("Your profile is waiting for approval.")).toBeVisible();
  await ctx.close();
});

test("approve the profile and see it live", async ({ page }) => {
  await page.goto(applicationUrl);
  await page.getByRole("link", { name: "Review their profile" }).click();
  await expect(page.getByRole("heading", { name: "Profile waiting for approval" })).toBeVisible();
  await page.getByRole("button", { name: "Approve and publish" }).click();
  await expect(page.getByRole("status").getByText(`Approved. Live at /team/${HANDLE}.`)).toBeVisible();

  await page.goto(`/team/${HANDLE}`);
  await expect(page.getByRole("heading", { level: 1 })).toHaveAccessibleName(APPLICANT.name);
  await expect(page.getByText("Motion designer. I make interfaces feel alive")).toBeVisible();
});

import { expect, test, type BrowserContext } from "@playwright/test";

// Phase 6 end to end, on the local PGlite database:
// build a form → attach it to a role → apply → move to Hired → team invite →
// accept it → fill in the profile → approve → the profile is live on /team.
// The e2e server has no Cloudinary keys, so nothing is uploaded and the CV question is
// optional; signed private uploads are covered by the unit tests.

const ROLE = { slug: "motion-designer", title: "Motion Designer" };
const APPLICANT = { name: "Tanvir Hasan", email: "tanvir.e2e@example.com" };
const HANDLE = "tanvir-e2e";

test.describe.configure({ mode: "serial" });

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

test("apply with the role's questions", async ({ browser }) => {
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  // On-demand revalidation: the apply page picks up the attached form on a following request.
  await expect(async () => {
    await page.goto(`/careers/${ROLE.slug}/apply`);
    await expect(page.getByText("Main tool")).toBeVisible({ timeout: 1000 });
  }).toPass({ timeout: 20_000 });
  const form = page.getByRole("form", { name: `Apply for ${ROLE.title}` });
  await form.getByLabel("Full name").fill(APPLICANT.name);
  await form.getByLabel("Email").fill(APPLICANT.email);
  // Without upload keys the CV question is optional and shows no file input.
  await expect(form.locator('input[type="file"]')).toHaveCount(0);
  await form.getByLabel("Portfolio, GitHub or LinkedIn").fill("https://example.com/tanvir");
  await form.getByRole("radio", { name: "Rive" }).check();
  await form.getByRole("checkbox", { name: /I agree that shakilxvs may store my application/ }).check();
  await form.getByRole("button", { name: "Send application" }).click();
  await expect(page.getByText("Application received.")).toBeVisible();
  await expect(page.getByText(/Reference AP-[0-9A-F]{8}/)).toBeVisible();
  await ctx.close();
});

test("review the application and move to Hired", async ({ page }) => {
  await page.goto("/admin/applications");
  await page.getByRole("link", { name: APPLICANT.name }).click();
  await expect(page).toHaveURL(/\/admin\/applications\/[0-9a-f-]{36}$/);
  applicationUrl = page.url();
  await expect(page.getByText("Rive")).toBeVisible();

  await expect(page.getByText("https://example.com/tanvir")).toBeVisible();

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

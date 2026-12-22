import { expect, test, type BrowserContext } from "@playwright/test";

// Phase 6 end to end, on the local PGlite database:
// build the role's form in its editor (with a conditional question) → apply → move to Hired → team invite →
// accept it → fill in the profile → approve → the profile is live on /team.
// The e2e server has no Cloudinary keys, so nothing is uploaded and the CV question is
// optional; signed private uploads are covered by the unit tests.

const ROLE = { slug: "motion-designer", title: "Motion Designer" };
const APPLICANT = { name: "Tanvir Hasan", email: "tanvir.e2e@example.com" };
const HANDLE = "tanvir-e2e";

test.describe.configure({ mode: "serial" });

let inviteUrl = "";
let applicationUrl = "";

test("the sample role starts as a draft, and the owner opens it", async ({ page }) => {
  await page.goto("/admin/jobs");
  await page.getByRole("link", { name: ROLE.title, exact: true }).click();
  await expect(page.locator(".re-status")).toHaveText("Draft");
  await page.getByRole("tab", { name: "Publish" }).click();
  await page.getByRole("radiogroup", { name: "Status" }).getByRole("radio", { name: /^Open/ }).check();
  await page.getByRole("button", { name: /^Save/ }).first().click();
  await expect(page.locator(".re-status")).toHaveText("Open");
});

test("build the role's application form in its editor", async ({ page }) => {
  await page.goto("/admin/jobs");
  await page.getByRole("link", { name: ROLE.title, exact: true }).click();
  await page.getByRole("tab", { name: /^Application form/ }).click();
  await expect(page).toHaveURL(/tab=form/);
  const builder = page.locator(".fb-build");

  // A required single choice.
  await builder.getByRole("button", { name: "Add a field" }).click();
  await builder.getByRole("group", { name: "Add a field" }).getByRole("button", { name: /^Choice buttons/ }).click();
  await builder.getByLabel("Question", { exact: true }).fill("Main tool");
  await builder.getByLabel("Choice 1", { exact: true }).fill("After Effects");
  await builder.getByLabel("Choice 2", { exact: true }).fill("Rive");
  await builder.getByLabel("Choice 2", { exact: true }).press("Enter");
  await builder.getByLabel("Choice 3", { exact: true }).fill("Blender");
  await builder.getByLabel("Required", { exact: true }).check();

  // A short text shown only to people who pick Rive.
  await builder.getByRole("button", { name: "Add a field" }).click();
  await builder.getByRole("group", { name: "Add a field" }).getByRole("button", { name: /^Short text/ }).click();
  await builder.getByLabel("Question", { exact: true }).fill("Which Rive features do you use?");
  await builder.getByLabel("Show this question").selectOption("when");
  await builder.getByLabel("When", { exact: true }).selectOption({ label: "Main tool" });
  await builder.getByLabel("Value", { exact: true }).selectOption("Rive");
  await expect(builder.getByText("Shows when “Main tool” is Rive")).toBeVisible();

  // The live preview follows the condition.
  const preview = page.getByRole("complementary", { name: "Preview" });
  await expect(preview.getByText("Which Rive features do you use?")).toBeHidden();
  await preview.getByRole("radio", { name: "Rive" }).check();
  await expect(preview.getByText("Which Rive features do you use?")).toBeVisible();

  await page.getByRole("button", { name: "Save form" }).click();
  await expect(page.getByText("Form saved. The apply page shows these questions now.")).toBeVisible();
  // The first save gives the role its own form and the page refreshes with it. The editor keeps
  // its tab and the builder still says it saved once that lands.
  await expect(page.getByText("This role asks the default questions.")).toBeHidden();
  await page.waitForLoadState("networkidle");
  await expect(page.getByText("Form saved. The apply page shows these questions now.")).toBeVisible();
  await expect(page.getByRole("tab", { name: /^Application form/ })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByText("All changes saved")).toBeVisible();
  await page.reload();
  await expect(page.getByRole("tab", { name: /^Application form/ })).toHaveAttribute("aria-selected", "true");
  await expect(page.locator(".fb-card").filter({ hasText: "Which Rive features do you use?" })).toBeVisible();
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
  await expect(form.getByLabel(/Which Rive features do you use\?/)).toBeHidden();
  await form.getByRole("radio", { name: "Rive" }).check();
  await form.getByLabel(/Which Rive features do you use\?/).fill("State machines and data binding");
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
  await expect(page.getByText("Rive", { exact: true })).toBeVisible();
  await expect(page.getByText("State machines and data binding")).toBeVisible();

  await expect(page.getByText("https://example.com/tanvir")).toBeVisible();

  const stage = page.getByRole("complementary", { name: "Stage" });
  await stage.getByRole("button", { name: "Offer sent", exact: true }).click();
  await expect(page.getByText("Moved to Offer sent.")).toBeVisible();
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

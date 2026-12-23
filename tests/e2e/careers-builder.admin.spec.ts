import { expect, test, type Locator, type Page } from "@playwright/test";
import { autoConfirm } from "./support/confirm";
import { alertLogged } from "./support/email-log";

// The owner posts a role from scratch in the console: a new role, its own application form with
// radio buttons, checkboxes, a number, an address and a file upload, then opens it. A visitor
// applies, and the owner reads the answers. On the local PGlite database; without Cloudinary
// keys the file question is optional and shows no file picker (uploads are covered by unit tests).

const ROLE = { title: "Social Media Associate", slug: "social-media-associate" };
const APPLICANT = { name: "Farhana Akter", email: "farhana.builder.e2e@example.com" };

test.describe.configure({ mode: "serial" });

/** Adds a field from the palette and opens its settings. */
async function addField(builder: Locator, kind: RegExp) {
  await builder.getByRole("button", { name: "Add a field" }).click();
  await builder.getByRole("group", { name: "Add a field" }).getByRole("button", { name: kind }).click();
}

/** Fills a question's choices, adding rows as needed. */
async function choices(builder: Locator, options: string[]) {
  for (const [i, o] of options.entries()) {
    if (i >= 2) await builder.getByLabel(`Choice ${i}`, { exact: true }).press("Enter");
    await builder.getByLabel(`Choice ${i + 1}`, { exact: true }).fill(o);
  }
}

async function openApply(page: Page) {
  // On-demand revalidation: the apply page picks up the new role on a following request.
  await expect(async () => {
    await page.goto(`/careers/${ROLE.slug}/apply`);
    await expect(page.getByRole("form", { name: `Apply for ${ROLE.title}` })).toBeVisible({ timeout: 1000 });
  }).toPass({ timeout: 20_000 });
}

test("the owner builds a new role and its form from scratch, then opens it", async ({ page }) => {
  await autoConfirm(page);
  await page.goto("/admin/jobs");
  await page.getByRole("link", { name: "New role" }).first().click();
  await expect(page.getByRole("heading", { level: 1, name: "New role" })).toBeVisible();
  await expect(page.getByText("Blank, with the Standard questions.")).toBeVisible();

  await page.getByLabel("Job title").fill(ROLE.title);
  await page.getByLabel("Intro").fill("Plan, post and grow our social channels, and report what works.");

  await page.getByRole("tab", { name: /^Application form/ }).click();
  const builder = page.locator(".fb-build");
  // Start from nothing: the Blank template clears the Standard questions.
  await builder.getByLabel("Start from").selectOption({ label: "Blank: Only name, email and the privacy notice. Add your own questions." });
  await expect(builder.getByText("No questions yet.")).toBeVisible();

  await addField(builder, /^Radio buttons/);
  await builder.getByLabel("Question", { exact: true }).fill("Which platform do you know best?");
  await choices(builder, ["Instagram", "TikTok", "LinkedIn"]);
  await builder.getByLabel("Required", { exact: true }).check();

  await addField(builder, /^Checkboxes/);
  await builder.getByLabel("Question", { exact: true }).fill("Which tools do you use?");
  await choices(builder, ["Canva", "CapCut", "Meta Business Suite"]);

  await addField(builder, /^Number/);
  await builder.getByLabel("Question", { exact: true }).fill("Years of experience");
  await builder.getByLabel("Lowest allowed").fill("0");
  await builder.getByLabel("Highest allowed").fill("30");

  await addField(builder, /^Address/);
  await builder.getByLabel("Question", { exact: true }).fill("Where are you based?");
  await builder.getByLabel(/^Required/).check();

  await addField(builder, /^File upload/);
  await builder.getByLabel("Question", { exact: true }).fill("Your best work");

  // The live preview shows the applicant's view as it is built.
  const preview = page.getByRole("complementary", { name: "Preview" });
  await expect(preview.getByRole("radio", { name: "TikTok" })).toBeVisible();
  await expect(preview.getByRole("checkbox", { name: "CapCut" })).toBeVisible();
  await expect(preview.getByRole("group", { name: /Where are you based\?/ }).getByLabel("Postcode")).toBeVisible();

  // Kept as a template for the next role like it.
  await builder.getByRole("button", { name: "Save as template" }).click();
  await builder.getByLabel("Template name").fill("Social media roles");
  await builder.getByRole("button", { name: "Save template" }).click();
  await expect(builder.getByText("Saved as the template “Social media roles”.")).toBeVisible();

  // Saved and opened from the builder: the questions go with the role's first save.
  await expect(page.locator(".fb-bar").getByText("5 questions")).toBeVisible();
  await page.locator(".fb-bar").getByRole("button", { name: "Save and open" }).click();
  await expect(page).toHaveURL(/\/admin\/jobs\/[0-9a-f-]{36}\?created=1$/);
  await expect(page.getByText("Role created and open for applications, with 5 questions on its application form.")).toBeVisible();
  await expect(page.locator(".re-status").getByText("Open", { exact: true })).toBeVisible();
  await page.getByRole("tab", { name: /^Application form/ }).click();
  await expect(page.locator(".fb-card")).toHaveCount(5);
  await expect(page.locator(".fb-card").first()).toContainText("Radio buttons");

  await page.goto("/admin/jobs/templates");
  await expect(page.getByRole("link", { name: "Social media roles" })).toBeVisible();
});

test("a visitor applies with the new questions", async ({ browser }) => {
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  await openApply(page);
  const form = page.getByRole("form", { name: `Apply for ${ROLE.title}` });
  await form.getByLabel("Full name").fill(APPLICANT.name);
  await form.getByLabel("Email").fill(APPLICANT.email);
  await expect(form.locator('input[type="file"]')).toHaveCount(0);

  // The required radio and address are checked before anything is sent.
  await form.getByRole("checkbox", { name: /I agree that shakilxvs may store my application/ }).check();
  await form.getByRole("button", { name: "Send application" }).click();
  await expect(page.getByText("Pick an option for “Which platform do you know best?”.").first()).toBeVisible();
  await expect(page.getByText("Add the street, city and country for “Where are you based?”.").first()).toBeVisible();
  await expect(page.getByText("Application received.")).toBeHidden();

  await form.getByRole("radio", { name: "TikTok" }).check();
  await form.getByRole("checkbox", { name: "Canva" }).check();
  await form.getByRole("checkbox", { name: "CapCut" }).check();
  await form.getByLabel(/Years of experience/).fill("3");
  const address = form.getByRole("group", { name: /Where are you based\?/ });
  await address.getByLabel("Street address").fill("House 12, Road 5, Dhanmondi");
  await address.getByLabel("City").fill("Dhaka");
  await address.getByLabel(/Postcode/).fill("1209");
  await address.getByLabel("Country").fill("Bangladesh");
  await form.getByRole("button", { name: "Send application" }).click();
  await expect(page.getByText("Application received.")).toBeVisible();
  await ctx.close();
});

test("the owner sees every answer in admin", async ({ page }) => {
  await page.goto("/admin/applications");
  await page.getByRole("link", { name: APPLICANT.name }).click();
  const answers = page.getByRole("region", { name: "Answers" });
  const answer = (q: string) => answers.locator("dt", { hasText: q }).locator("+ dd");
  await expect(answer("Which platform do you know best?")).toHaveText("TikTok");
  await expect(answer("Which tools do you use?")).toHaveText("Canva, CapCut");
  await expect(answer("Years of experience")).toHaveText("3");
  await expect(answer("Where are you based?")).toHaveText("House 12, Road 5, Dhanmondi, Dhaka, 1209, Bangladesh");
});

test("the admin inbox got an alert for the application", async ({ page }) => {
  await alertLogged(page, "application-alert");
});

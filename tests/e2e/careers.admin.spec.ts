import { expect, test } from "@playwright/test";

// The Social Media & Marketing role (added by migration 0015) end to end on the local PGlite
// database: the public role page, applying with its own questions (server-side validation
// first), then the answers in admin and in the CSV export. The e2e server has no Cloudinary
// keys, so the CV question is optional here; signed uploads are covered by the unit tests.

const ROLE = { slug: "social-media-marketing", title: "Social Media & Marketing Associate" };
const APPLICANT = { name: "Nusrat Jahan", email: "nusrat.e2e@example.com" };

test.describe.configure({ mode: "serial" });

test("the role is listed with what we provide and its requirements", async ({ browser }) => {
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  // /careers itself is prerendered by a build with no database here (the production build migrates
  // first, so it lists the role); the role page renders on demand from the database.
  await page.goto(`/careers/${ROLE.slug}`);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(ROLE.title);
  await expect(page.getByRole("heading", { name: "What we provide" })).toBeVisible();
  await expect(page.getByText("Female candidates only.")).toBeVisible();
  await expect(page.getByText("Negotiable", { exact: true })).toBeVisible();
  await expect(page.getByText("Part-time", { exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "Apply now" })).toHaveAttribute("href", `/careers/${ROLE.slug}/apply`);
  await ctx.close();
});

test("apply with the role's questions", async ({ browser }) => {
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  await page.goto(`/careers/${ROLE.slug}/apply`);
  const form = page.getByRole("form", { name: `Apply for ${ROLE.title}` });

  // The server checks the answers: an empty send comes back with a message on each question.
  await form.getByRole("button", { name: "Send application" }).click();
  await expect(page.getByText("Some answers need a look.")).toBeVisible();
  await expect(form.getByText("Answer “Phone number”.")).toBeVisible();
  await expect(form.getByText("Pick an option for “Gender”.")).toBeVisible();

  await form.getByLabel("Full name").fill(APPLICANT.name);
  await form.getByLabel("Email", { exact: true }).fill(APPLICANT.email);
  await form.getByLabel("Phone number", { exact: true }).fill("+880 1712 345678");
  await form.getByRole("radiogroup", { name: "Gender" }).getByRole("radio", { name: "Female" }).check();
  await form.getByLabel("City and country").fill("Dhaka, Bangladesh");
  await form.getByRole("radiogroup", { name: "Your English level" }).getByRole("radio", { name: "Fluent" }).check();
  const devices = form.getByRole("group", { name: "Which devices do you have?" });
  await devices.getByRole("checkbox", { name: "Laptop" }).check();
  await devices.getByRole("checkbox", { name: "Tablet" }).check();
  await form.getByLabel("Hours you can give each week").fill("5");
  await form.getByLabel("Earliest start date").fill("2027-01-15");
  await form.getByLabel("Expected salary").fill("15,000 BDT");
  await form.getByLabel("Your social profile").fill("https://instagram.com/nusrat.e2e");
  await form.getByLabel("Who referred you?").fill("Rafi Ahmed");
  await form.getByLabel("Why you?").fill("I run two small brand pages and edit Reels for them every week.");
  await expect(form.locator('input[type="file"]')).toHaveCount(0);
  await form.getByRole("checkbox", { name: /I agree that shakilxvs may store my application/ }).check();
  await form.getByRole("button", { name: "Send application" }).click();
  await expect(page.getByText("Application received.")).toBeVisible();
  await expect(page.getByText(/Reference AP-[0-9A-F]{8}/)).toBeVisible();
  await ctx.close();
});

test("the answers are in admin and in the CSV export", async ({ page }) => {
  await page.goto("/admin/applications");
  await page.getByRole("link", { name: APPLICANT.name }).click();
  await expect(page).toHaveURL(/\/admin\/applications\/[0-9a-f-]{36}$/);
  const answers = page.getByRole("region", { name: "Answers" });
  await expect(answers.getByText("Laptop, Tablet")).toBeVisible();
  await expect(answers.getByText("Fluent")).toBeVisible();
  await expect(answers.getByText("2027-01-15")).toBeVisible();
  await expect(answers.getByText("Rafi Ahmed")).toBeVisible();

  await page.goto("/admin/applications");
  const href = await page.getByRole("link", { name: "Export CSV" }).getAttribute("href");
  expect(href).toBe("/api/admin/applications.csv");
  const res = await page.request.get(href!);
  expect(res.status()).toBe(200);
  expect(res.headers()["content-type"]).toContain("text/csv");
  const csv = await res.text();
  const [head, ...rows] = csv.replace(/^\uFEFF/, "").trim().split("\r\n");
  expect(head).toContain('"Which devices do you have?"');
  expect(head).toContain('"Expected salary"');
  const mine = rows.find((r) => r.includes(APPLICANT.email));
  expect(mine).toContain('"Laptop, Tablet"');
  expect(mine).toContain('"15,000 BDT"');
  expect(mine).toContain(`"${ROLE.title}"`);
});

test("Careers lists roles with honest counts and a New role button", async ({ page }) => {
  await page.goto("/admin/jobs");
  await expect(page.getByRole("heading", { level: 1, name: "Careers" })).toBeVisible();
  await expect(page.getByText(/\d+ roles? live on the site/)).toBeVisible();
  const row = page.locator(".cr-row").filter({ has: page.getByRole("link", { name: ROLE.title, exact: true }) });
  await expect(row.getByText("Open", { exact: true })).toBeVisible();
  await expect(row.getByRole("link", { name: /applicants? for/ })).toBeVisible();
  await page.getByRole("link", { name: "Draft", exact: false }).first().click();
  await expect(page).toHaveURL(/view=draft/);
});

test("a new role starts as a draft with the Standard form", async ({ page }) => {
  await page.goto("/admin/jobs");
  await page.getByRole("link", { name: "New role" }).first().click();
  await expect(page.getByRole("heading", { level: 1, name: "New role" })).toBeVisible();
  await page.getByLabel("Job title").fill("Video Editor (e2e)");
  await page.getByLabel("Intro").fill("Cut short videos for our clients' social channels.");
  await page.getByRole("button", { name: "Save draft" }).click();
  await expect(page).toHaveURL(/\/admin\/jobs\/[0-9a-f-]{36}\?created=1$/);
  await expect(page.getByText(/^Role created as a draft, with \d+ questions on its application form\.$/)).toBeVisible();
  await page.getByRole("button", { name: "Edit the form" }).click();
  await expect(page.getByRole("tab", { name: /^Application form/ })).toHaveAttribute("aria-selected", "true");
  await expect(page.locator(".fb-card").filter({ hasText: "Phone number" })).toBeVisible();
  await expect(page.locator(".fb-card").filter({ hasText: "CV" })).toBeVisible();

  // Publish tab: the checklist and the status choice.
  await page.getByRole("tab", { name: "Publish" }).click();
  await expect(page.getByRole("radio", { name: /^Draft/ })).toBeChecked();
  await expect(page.getByText("At least one responsibility")).toBeVisible();
  await page.getByRole("tab", { name: "Applicants" }).click();
  await expect(page.getByText("No applications yet.")).toBeVisible();
});

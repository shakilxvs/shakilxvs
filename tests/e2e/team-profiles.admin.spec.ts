import { expect, test, type Browser, type Page } from "@playwright/test";

// Team profiles end to end (audit rows F4 and K3), on the local PGlite database:
// - the owner gives a person skills, technologies, experience and projects in Admin → Team;
// - an invited member fills the same fields in the hub and sends them for approval: the
//   member and the admins get the "submitted" emails;
// - the owner rewrites the "approved" email's text in the email center, then approves: the
//   "approved" emails go out (EMAIL_SINK=1: nothing leaves the machine);
// - everything shows on /team/<handle> and on the member's portfolio.

// Fresh names for each run of the group, so a serial retry starts clean.
const RUN = Date.now().toString(36).slice(-6);
const ADMIN_MADE = { name: "Nadia Rahman", handle: `nadia-${RUN}` };
const MEMBER = { name: `Rafi Hasan ${RUN}`, email: `rafi.${RUN}@example.com`, password: "rafi-e2e-password", handle: `rafi-${RUN}`, folio: `rafi-${RUN}` };

test.describe.configure({ mode: "serial" });

let inviteUrl = "";

/** The member's own browser, from their own address: sign-in is rate limited per IP. */
const memberContext = (browser: Browser) =>
  browser.newContext({ storageState: { cookies: [], origins: [] }, extraHTTPHeaders: { "x-forwarded-for": `10.47.${Date.now() % 250}.${Math.floor(Math.random() * 250) + 1}` } });

async function member(browser: Browser) {
  const ctx = await memberContext(browser);
  const page = await ctx.newPage();
  await page.goto("/sign-in?next=%2Fhub%2Fprofile");
  await page.getByLabel("Email").fill(MEMBER.email);
  await page.getByLabel("Password").fill(MEMBER.password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/hub\/profile/);
  return { ctx, page };
}

/** Skills, one technology, one role and one project in the shared profile editor. */
async function fillExtras(page: Page, o: { skills: string; tech: string; role: string; org: string; project: "work" | { title: string; year: string; url: string; note: string } }) {
  await page.getByRole("textbox", { name: /^Skills/ }).fill(o.skills);
  await page.getByRole("textbox", { name: "Add a technology" }).fill(o.tech);
  // Each match reads "Add <name> <category>".
  await page.getByRole("list", { name: "Matching technologies" }).getByRole("button", { name: new RegExp(`^Add ${o.tech} `) }).first().click();
  await expect(page.getByRole("list", { name: "Chosen technologies" }).getByText(o.tech, { exact: true })).toBeVisible();

  await page.getByRole("button", { name: "Add a role" }).click();
  const role = page.getByRole("group", { name: "Role 1" });
  await role.getByLabel("Role", { exact: true }).fill(o.role);
  await role.getByLabel("Company or team").fill(o.org);
  await role.getByLabel("From").fill("2021-06");
  await role.getByLabel("What you did").fill("Built internal tools.");

  await page.getByRole("button", { name: "Add a project" }).click();
  const project = page.getByRole("group", { name: "Project 1" });
  if (o.project === "work") {
    await project.getByRole("combobox", { name: "Type" }).selectOption("work");
    await project.getByRole("combobox", { name: "Project", exact: true }).selectOption({ index: 0 });
  } else {
    await project.getByRole("combobox", { name: "Type" }).selectOption("free");
    await project.getByLabel("Title").fill(o.project.title);
    await project.getByLabel("Year").fill(o.project.year);
    await project.getByLabel("Link").fill(o.project.url);
    await project.getByLabel("One line about it").fill(o.project.note);
  }
}

/** The email log has a message from this template (the sink records it as sent). */
async function logged(page: Page, template: string) {
  await expect(async () => {
    await page.goto(`/admin/email?template=${template}`);
    await expect(page.getByRole("cell", { name: template }).first()).toBeVisible({ timeout: 2000 });
  }).toPass({ timeout: 20_000 });
}

test("the owner adds skills, technologies, experience and a studio project in Admin → Team", async ({ page }) => {
  await page.goto("/admin/people/new");
  await page.getByRole("textbox", { name: "Name", exact: true }).fill(ADMIN_MADE.name);
  await page.getByRole("textbox", { name: "Handle", exact: true }).fill(ADMIN_MADE.handle);
  await page.getByRole("textbox", { name: "Role", exact: true }).first().fill("Researcher");
  await fillExtras(page, { skills: "User research\nUsability testing", tech: "Figma", role: "Researcher", org: "Northwind", project: "work" });
  await page.getByRole("combobox", { name: "Who can see this profile" }).selectOption("public");
  await page.getByRole("combobox", { name: "Status" }).selectOption("active");
  await page.getByRole("button", { name: /^Save/ }).click();
  await expect(page).toHaveURL(/\/admin\/people\/[0-9a-f-]{36}$/);

  await page.goto(`/team/${ADMIN_MADE.handle}`);
  await expect(page.getByRole("heading", { level: 1 })).toHaveAccessibleName(ADMIN_MADE.name);
  await expect(page.getByRole("list", { name: "Skills" }).getByText("Usability testing")).toBeVisible();
  await expect(page.getByRole("list", { name: "Technologies" }).getByText("Figma")).toBeVisible();
  const exp = page.getByRole("region", { name: "Experience" });
  await expect(exp.getByText("Researcher")).toBeVisible();
  await expect(exp.getByText(/Jun 2021/)).toBeVisible();
  // The studio project links to its case study.
  await expect(page.getByRole("region", { name: "Selected work" }).locator("a[href^='/work/']").first()).toBeVisible();
});

test("an invited member fills the same fields in the hub and sends them for approval", async ({ page, browser }) => {
  await page.goto("/admin/people/invite");
  const form = page.getByRole("form", { name: "Invite a team member" });
  await form.getByLabel("Name").fill(MEMBER.name);
  await form.getByLabel("Email").fill(MEMBER.email);
  await form.getByLabel("Role on the team").fill("Developer");
  await form.getByRole("button", { name: "Send invite" }).click();
  const banner = page.getByText(/Single-use link, valid 72 hours:/);
  await expect(banner).toBeVisible();
  inviteUrl = /(https?:\/\/\S+\/join\?token=[A-Za-z0-9_-]{43})/.exec((await banner.textContent()) ?? "")?.[1] ?? "";
  expect(inviteUrl).not.toBe("");

  const ctx = await memberContext(browser);
  const hub = await ctx.newPage();
  await hub.goto(new URL(inviteUrl).pathname + new URL(inviteUrl).search);
  await hub.getByLabel("Password", { exact: true }).fill(MEMBER.password);
  await hub.getByLabel("Type it again").fill(MEMBER.password);
  await hub.getByRole("button", { name: "Join the team" }).click();
  await expect(hub).toHaveURL(/\/hub\/profile/);

  await hub.getByLabel("Handle").fill(MEMBER.handle);
  await hub.getByLabel("Short bio").fill("Developer. I build dashboards people enjoy using.");
  await hub.getByRole("radio", { name: /^Public/ }).check();
  await fillExtras(hub, {
    skills: "Accessibility\nPerformance",
    tech: "React",
    role: "Developer",
    org: "Acme",
    project: { title: "Habit tracker", year: "2023", url: "https://github.com/rafi-e2e/habits", note: "A small app for daily habits." },
  });
  await hub.getByRole("button", { name: "Send for approval" }).click();
  await expect(hub.getByText("Sent for approval.")).toBeVisible();
  await ctx.close();

  // The member got a receipt and the admins an alert.
  await logged(page, "profile-submitted");
  await logged(page, "profile-review-alert");
});

test("the owner rewrites the approval email's text in the email center", async ({ page }) => {
  await page.goto("/admin/email/templates?t=profile-approved");
  const form = page.getByRole("form", { name: "Text of profile-approved" });
  await form.getByLabel("Subject").fill("You're on the team, {first}");
  await form.getByRole("textbox", { name: "Heading", exact: true }).fill("Welcome to the team page, {first}");
  // The preview follows without saving, with the sample member's name filled in.
  await expect(page.getByTestId("email-subject")).toHaveText("You're on the team, Rafi");
  await expect(page.frameLocator('[data-testid="email-preview"]').locator("body")).toContainText("Welcome to the team page, Rafi");
  await form.getByRole("button", { name: "Save text" }).click();
  await expect(page.getByText("Text saved. New emails use it.")).toBeVisible();
  await page.reload();
  await expect(page.getByRole("form", { name: "Text of profile-approved" }).getByLabel("Subject")).toHaveValue("You're on the team, {first}");
});

test("approve: the profile is live with its extras, and the approval emails go out", async ({ page }) => {
  await page.goto(`/admin/people?status=pending`);
  await page.getByRole("link", { name: MEMBER.name }).click();
  await expect(page.getByRole("heading", { name: "Profile waiting for approval" })).toBeVisible();
  await expect(page.getByText("Accessibility").first()).toBeVisible();
  await page.getByRole("button", { name: "Approve and publish" }).click();
  await expect(page.getByRole("status").getByText(`Approved. Live at /team/${MEMBER.handle}.`)).toBeVisible();
  await logged(page, "profile-approved");
  await logged(page, "profile-approved-alert");

  await page.goto(`/team/${MEMBER.handle}`);
  await expect(page.getByRole("list", { name: "Skills" }).getByText("Performance")).toBeVisible();
  await expect(page.getByRole("list", { name: "Technologies" }).getByText("React")).toBeVisible();
  await expect(page.getByRole("region", { name: "Experience" }).getByText("Acme")).toBeVisible();
  await expect(page.getByRole("link", { name: /Habit tracker/ })).toHaveAttribute("href", "https://github.com/rafi-e2e/habits");
});

test("the member's portfolio shows the approved skills, experience and projects", async ({ browser }) => {
  const { ctx, page } = await member(browser);
  await page.goto("/hub/portfolio");
  await page.getByRole("textbox", { name: "Username" }).fill(MEMBER.folio);
  await expect(page.locator("#username-check")).toHaveText(`${MEMBER.folio}.shakilxvs.com is yours if you save.`);
  const preview = page.getByRole("complementary", { name: "Preview" });
  await expect(preview.getByRole("heading", { name: "Experience" })).toBeVisible();
  await page.getByRole("button", { name: "Publish" }).click();
  await expect(page.getByText("Published. Your page is live.")).toBeVisible();
  await ctx.close();

  const visitor = await browser.newContext({ storageState: { cookies: [], origins: [] } });
  const pub = await visitor.newPage();
  await pub.goto(`/u/${MEMBER.folio}`);
  await expect(pub.getByRole("list", { name: "Skills" }).getByText("Accessibility")).toBeVisible();
  await expect(pub.getByRole("list", { name: "Technologies" }).getByText("React")).toBeVisible();
  await expect(pub.getByRole("heading", { name: "Experience" })).toBeVisible();
  await expect(pub.getByText("Acme")).toBeVisible();
  await expect(pub.getByRole("link", { name: /Habit tracker/ })).toHaveAttribute("href", "https://github.com/rafi-e2e/habits");
  await visitor.close();
});

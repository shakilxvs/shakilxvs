import { defineConfig, devices } from "@playwright/test";
import { ADMIN_STATE, E2E_ADMIN } from "./tests/e2e/support/admin";
import { PROXY_PORT } from "./tests/e2e/support/portfolio";

// E2E_PORT lets parallel checkouts run their own server side by side.
const PORT = Number(process.env.E2E_PORT ?? 3100);
const BASE = `http://localhost:${PORT}`;

// Runs against a production build (`npm run build` first; the build itself needs no database).
// The server reads content from a fresh local PGlite database prepared by scripts/e2e-db.ts
// (migrated, seeded, one test admin), so the admin flow and the public pages are tested together.
export default defineConfig({
  testDir: "tests/e2e",
  fullyParallel: true,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? "github" : "list",
  use: { baseURL: BASE, trace: "retain-on-failure" },
  projects: [
    // Checks that read the freshly seeded site whole (the public crawl, sample roles still drafts) run
    // first, on their own: admin specs add questions, open roles and publish while they would be reading.
    { name: "fresh", grep: /@fresh/, testIgnore: /admin\./, use: { ...devices["Desktop Chrome"] } },
    { name: "desktop", grepInvert: /@fresh/, use: { ...devices["Desktop Chrome"] }, testIgnore: /admin\./ },
    { name: "phone", grepInvert: /@fresh/, use: { ...devices["Pixel 7"] }, testIgnore: /admin\./ },
    { name: "admin-setup", testMatch: /admin\.setup\.ts/, dependencies: ["fresh"], use: { ...devices["Desktop Chrome"] } },
    // Admin specs write through server actions, and every query queues on one PGlite process, so a
    // busy full run needs more than the default 5 s for a write to show. Still waits on state, not time.
    {
      name: "admin",
      expect: { timeout: 10_000 },
      testMatch: /admin\.spec\.ts/,
      testIgnore: /cms\.admin\.spec\.ts/,
      dependencies: ["admin-setup"],
      use: { ...devices["Desktop Chrome"], storageState: ADMIN_STATE, viewport: { width: 1440, height: 900 } },
    },
    // Site CMS edits change shared pages (home, theme), so they run after everything else, and
    // one file at a time: two specs editing and publishing the home draft at once undo each
    // other (cms.admin restores versions and puts the home back).
    // Publish also puts every site-wide draft live (theme, texts), so specs in parallel ship each other's drafts.
    {
      name: "cms",
      workers: 1,
      expect: { timeout: 10_000 },
      testMatch: /cms\.admin\.spec\.ts/,
      dependencies: ["admin-setup", "desktop", "phone", "admin"],
      use: { ...devices["Desktop Chrome"], storageState: ADMIN_STATE, viewport: { width: 1440, height: 900 } },
    },
  ],
  webServer: [
    {
      command: `npx tsx scripts/e2e-db.ts && npx next start -p ${PORT}`,
      url: BASE,
      reuseExistingServer: !process.env.CI,
      timeout: 120_000,
      env: {
        PGLITE_DIR: ".data/e2e",
        CONTENT_SOURCE: "db",
        DATABASE_URL: "",
        ADMIN_EMAILS: E2E_ADMIN.email,
        BETTER_AUTH_URL: BASE,
        BETTER_AUTH_SECRET: "e2e".repeat(12),
        E2E_ADMIN_EMAIL: E2E_ADMIN.email,
        E2E_ADMIN_PASSWORD: E2E_ADMIN.password,
        // Email goes to a local sink: never to Resend, even if a key is in the shell.
        EMAIL_SINK: "1",
        RESEND_API_KEY: "",
        // The assistant runs on site search only: no model, never a provider call.
        ASSISTANT_PROVIDER: "none",
      },
    },
    // The portfolio Worker in front of the app, on <name>.localhost (tests/e2e/support/portfolio.ts).
    {
      command: "npx tsx scripts/e2e-portfolio-proxy.ts",
      port: PROXY_PORT,
      reuseExistingServer: !process.env.CI,
      timeout: 60_000,
      env: { E2E_PROXY_PORT: String(PROXY_PORT), E2E_ORIGIN: BASE },
    },
  ],
});

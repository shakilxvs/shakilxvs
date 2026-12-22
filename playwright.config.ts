import { defineConfig, devices } from "@playwright/test";
import { ADMIN_STATE, E2E_ADMIN, E2E_CLOUDINARY } from "./tests/e2e/support/admin";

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
    { name: "desktop", use: { ...devices["Desktop Chrome"] }, testIgnore: /admin\./ },
    { name: "phone", use: { ...devices["Pixel 7"] }, testIgnore: /admin\./ },
    { name: "admin-setup", testMatch: /admin\.setup\.ts/, use: { ...devices["Desktop Chrome"] } },
    {
      name: "admin",
      testMatch: /admin\.spec\.ts/,
      dependencies: ["admin-setup"],
      use: { ...devices["Desktop Chrome"], storageState: ADMIN_STATE, viewport: { width: 1440, height: 900 } },
    },
  ],
  webServer: {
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
      // Fake Cloudinary keys: uploads are switched on, and the tests answer for Cloudinary
      // (page.route), signing responses with this secret. Nothing reaches Cloudinary.
      CLOUDINARY_API_KEY: E2E_CLOUDINARY.apiKey,
      CLOUDINARY_API_SECRET: E2E_CLOUDINARY.apiSecret,
    },
  },
});

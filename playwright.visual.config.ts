import { defineConfig, devices } from "@playwright/test";

/**
 * Visual regression for the site CMS (Phase 5c): full-page screenshots of the public pages,
 * compared against a baseline taken from the build before the change.
 *   VR_BASE  server to shoot (default http://localhost:3201)
 *   VR_DIR   absolute folder for the baseline PNGs (default docs/screens/phase5c in the repo root)
 * Baseline: `npx playwright test -c playwright.visual.config.ts --update-snapshots`.
 */
const DIR = process.env.VR_DIR ?? `${process.cwd()}/../../docs/screens/phase5c`;

export default defineConfig({
  testDir: "tests/visual",
  fullyParallel: true,
  workers: 4,
  reporter: "list",
  snapshotPathTemplate: `${DIR}/{projectName}/{arg}{ext}`,
  expect: { toHaveScreenshot: { maxDiffPixelRatio: 0.002, animations: "disabled", caret: "hide" } },
  use: { baseURL: process.env.VR_BASE ?? "http://localhost:3201", reducedMotion: "reduce" },
  projects: [
    { name: "desktop-light", use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 }, colorScheme: "light" } },
    { name: "desktop-dark", use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 }, colorScheme: "dark" } },
    { name: "phone", use: { ...devices["Pixel 7"], colorScheme: "light" } },
  ],
});

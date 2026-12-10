import { defineConfig, devices } from "@playwright/test";

// Post-deploy smoke tests against a live deployment (no webServer here;
// BASE_URL points at the deployed app). Run with:
//   BASE_URL=https://mm-money-minder-1e8f-staging.fly.dev \
//     npx playwright test -c playwright.staging.config.ts
if (!process.env.BASE_URL) {
  throw new Error("BASE_URL must be set for staging smoke tests");
}

export default defineConfig({
  testDir: "./e2e/staging",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: 2,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: process.env.BASE_URL,
    trace: "on-first-retry",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
});

import { defineConfig, devices } from "@playwright/test";

// Post-deploy smoke tests against production (read-only; see
// e2e/production/smoke.spec.ts). Run with:
//   BASE_URL=https://mm-money-minder-1e8f.fly.dev \
//   SMOKE_USER_EMAIL=... SMOKE_USER_PASSWORD=... \
//     npx playwright test -c playwright.production.config.ts
if (!process.env.BASE_URL) {
  throw new Error("BASE_URL must be set for production smoke tests");
}

export default defineConfig({
  testDir: "./e2e/production",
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

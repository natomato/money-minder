import { defineConfig, devices } from "@playwright/test";

const PORT = process.env.PORT ?? "8811";

export default defineConfig({
  testDir: "./e2e",
  // Post-deploy smoke tests run via playwright.{staging,production}.config.ts
  testIgnore: ["staging/**", "production/**"],
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    trace: "on-first-retry",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command: "npm run start",
    url: `http://127.0.0.1:${PORT}`,
    reuseExistingServer: !process.env.CI,
    env: { PORT },
  },
});

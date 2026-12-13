import { expect, test } from "@playwright/test";

// Post-deploy smoke tests for production. Read-only by design: production
// has no SEED_ON_BOOT and no cleanup hook, so these tests must not create
// data. They log in as a dedicated smoke user (created once via
// prisma/create-user.js, credentials in GitHub Actions secrets) and assert
// the critical path renders. The login form post exercises actions behind
// the Fly proxy (CSRF origin check regression).

const email = process.env.SMOKE_USER_EMAIL;
const password = process.env.SMOKE_USER_PASSWORD;

test.describe("production smoke tests", () => {
  test("healthcheck responds", async ({ request }) => {
    const res = await request.get("/healthcheck");
    expect(res.status()).toBe(200);
  });

  test("smoke user can log in and reach their Scenarios", async ({ page }) => {
    if (!email || !password) {
      throw new Error("SMOKE_USER_EMAIL and SMOKE_USER_PASSWORD must be set");
    }

    await page.goto("/login?redirectTo=/scenarios");

    await page.getByRole("textbox", { name: /email/i }).fill(email);
    await page.getByLabel(/password/i).fill(password);
    await page.getByRole("button", { name: /log in/i }).click();

    await page.waitForURL("**/scenarios");
    await expect(
      page.getByRole("link", { name: /financial planner/i }),
    ).toBeVisible();
  });
});

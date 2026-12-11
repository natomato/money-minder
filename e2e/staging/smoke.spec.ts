import { expect, test } from "@playwright/test";

// Post-deploy smoke tests. These run against a real deployed environment
// (BASE_URL, e.g. staging on Fly) after deploy, in a real browser over
// https, behind the real TLS-terminating proxy. They exist to catch
// environment-specific failures that the local e2e suite cannot see,
// e.g. the React Router CSRF origin check rejecting action posts because
// the proxy forwards plain http (caught manually in Dec 2026).
//
// They rely only on seeded demo data (SEED_ON_BOOT=1 re-seeds on deploy)
// and clean up after themselves through the UI, since the deployed
// database is not reachable from the test runner.

test.describe("deployed smoke tests", () => {
  test("healthcheck responds", async ({ request }) => {
    const res = await request.get("/healthcheck");
    expect(res.status()).toBe(200);
  });

  test("seeded user can log in and see the demo Scenario", async ({ page }) => {
    await page.goto("/login?redirectTo=/scenarios");

    // This form submission is the regression test for action posts behind
    // the proxy: it goes through POST /login.data with an https Origin.
    await page.getByRole("textbox", { name: /email/i }).fill("alice@test.run");
    await page.getByLabel(/password/i).fill("aliceiscool");
    await page.getByRole("button", { name: /log in/i }).click();

    await page.waitForURL("**/scenarios");
    await expect(page.getByText("Living without the Pension")).toBeVisible();
  });
});

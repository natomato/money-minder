import { faker } from "@faker-js/faker";
import { expect, test } from "@playwright/test";

import { createDemoChart, deleteUserByEmail, loginAsNewUser } from "./helpers";

function testEmail() {
  return `${faker.internet.username()}-${Date.now()}@example.com`;
}

test.describe("smoke tests", () => {
  let userEmail: string | undefined;

  test.afterEach(async () => {
    if (userEmail) {
      await deleteUserByEmail(userEmail);
      userEmail = undefined;
    }
  });

  test("should allow you to register and login", async ({ page }) => {
    userEmail = testEmail();
    const password = faker.internet.password();

    await page.goto("/");

    await page.getByRole("link", { name: /sign up/i }).click();

    await page.getByRole("textbox", { name: /email/i }).fill(userEmail);
    await page.getByLabel(/password/i).fill(password);
    await page.getByRole("button", { name: /create account/i }).click();

    await page.getByRole("link", { name: /view charts/i }).click();
    await expect(page.getByText("No charts yet")).toBeVisible();

    await page.getByRole("button", { name: /logout/i }).click();
    await expect(page.getByRole("link", { name: /log in/i })).toBeVisible();
  });

  test("should show a user their chart", async ({ page, context }) => {
    userEmail = testEmail();
    const chartName = `Smoke Test Chart ${Date.now()}`;

    await loginAsNewUser(context, userEmail);
    await createDemoChart(userEmail, chartName);

    await page.goto("/charts");
    await page.getByRole("link", { name: chartName }).click();

    await expect(page.getByText("Balance Sheet")).toBeVisible();
    await expect(page.getByText("Salary")).toBeVisible();
  });
});

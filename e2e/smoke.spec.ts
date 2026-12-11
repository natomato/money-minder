import { faker } from "@faker-js/faker";
import { expect, test } from "@playwright/test";

import {
  createDemoScenario,
  deleteUserByEmail,
  loginAsNewUser,
} from "./helpers";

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

    await page.getByRole("link", { name: /view scenarios/i }).click();
    await expect(page.getByText("No Scenarios yet")).toBeVisible();

    await page.getByRole("button", { name: /logout/i }).click();
    await expect(page.getByRole("link", { name: /log in/i })).toBeVisible();
  });

  test("should show a user their Scenario", async ({ page, context }) => {
    userEmail = testEmail();
    const scenarioName = `Smoke Test Scenario ${Date.now()}`;

    await loginAsNewUser(context, userEmail);
    const scenario = await createDemoScenario(userEmail, scenarioName);

    await page.goto("/scenarios");
    await page.getByRole("link", { name: scenarioName }).click();

    await expect(page).toHaveURL(`/scenarios/${scenario.id}`);
    await expect(page.getByRole("heading", { name: "Balance" })).toBeVisible();
    await expect(page.getByText("Salary")).toBeVisible();
  });
});

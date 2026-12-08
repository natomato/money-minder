import { faker } from "@faker-js/faker";
import { expect, test } from "@playwright/test";

import { deleteUserByEmail, loginAsNewUser } from "./helpers";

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

    await page.getByRole("link", { name: /notes/i }).click();
    await page.getByRole("button", { name: /logout/i }).click();
    await expect(page.getByRole("link", { name: /log in/i })).toBeVisible();
  });

  test("should allow you to make a note", async ({ page, context }) => {
    userEmail = testEmail();
    const testNote = {
      title: faker.lorem.words(1),
      body: faker.lorem.sentences(1),
    };

    await loginAsNewUser(context, userEmail);

    await page.goto("/");

    await page.getByRole("link", { name: /notes/i }).click();
    await expect(page.getByText("No notes yet")).toBeVisible();

    await page.getByRole("link", { name: /\+ new note/i }).click();

    await page.getByRole("textbox", { name: /title/i }).fill(testNote.title);
    await page.getByRole("textbox", { name: /body/i }).fill(testNote.body);
    await page.getByRole("button", { name: /save/i }).click();

    await page.getByRole("button", { name: /delete/i }).click();

    await expect(page.getByText("No notes yet")).toBeVisible();
  });
});

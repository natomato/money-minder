import { faker } from "@faker-js/faker";
import type { Page } from "@playwright/test";
import { expect, test } from "@playwright/test";

import { deleteUserByEmail, loginAsNewUser } from "./helpers";

function testEmail() {
  return `${faker.internet.username()}-${Date.now()}@example.com`;
}

/** Fills in and submits the New Scenario form. */
async function createScenario(
  page: Page,
  {
    name,
    firstYear,
    lastYear,
    startingBalance,
    people,
  }: {
    name: string;
    firstYear: number;
    lastYear: number;
    startingBalance: number;
    people: { name: string; birthYear: number }[];
  },
) {
  await page.goto("/scenarios");
  await page.getByRole("link", { name: "New Scenario" }).click();
  await page.getByLabel("Scenario name").fill(name);
  await page.getByLabel("First Year").fill(String(firstYear));
  await page.getByLabel("Last Year").fill(String(lastYear));
  await page.getByLabel("Starting Balance").fill(String(startingBalance));
  for (const [index, person] of people.entries()) {
    const n = index + 1;
    if (n > 1) await page.getByRole("button", { name: "Add Person" }).click();
    await page.getByLabel(`Person ${n} name`).fill(person.name);
    await page
      .getByLabel(`Person ${n} birth year`)
      .fill(String(person.birthYear));
  }
  await page.getByRole("button", { name: "Create Scenario" }).click();
}

function ages(page: Page, personName: string) {
  return page.getByRole("list", { name: `${personName}'s age` });
}

/** The Person's age row reads their age in each Year, then their name. */
async function expectAges(page: Page, personName: string, years: number[]) {
  await expect(ages(page, personName).getByRole("listitem")).toHaveText([
    ...years.map(String),
    personName,
  ]);
}

test.describe("Scenarios and their Household", () => {
  let userEmail: string;

  test.beforeEach(async ({ context }) => {
    userEmail = testEmail();
    await loginAsNewUser(context, userEmail);
  });

  test.afterEach(async () => {
    await deleteUserByEmail(userEmail);
  });

  test("a new Scenario with People opens on its own URL and shows their ages on the Chart", async ({
    page,
  }) => {
    await createScenario(page, {
      name: "Retire Early",
      firstYear: 2025,
      lastYear: 2030,
      startingBalance: 50000,
      people: [
        { name: "Alice", birthYear: 1960 },
        { name: "Bob", birthYear: 1962 },
      ],
    });

    await expect(page).toHaveURL(/\/scenarios\/[^/]+$/);
    await expect(
      page.getByRole("heading", { name: "Retire Early" }),
    ).toBeVisible();
    await expectAges(page, "Alice", [65, 66, 67, 68, 69, 70]);
    await expectAges(page, "Bob", [63, 64, 65, 66, 67, 68]);

    await page.goto("/scenarios");
    await expect(
      page.getByRole("link", { name: "Retire Early" }),
    ).toBeVisible();
  });

  test("the Scenario list shows the most recently updated Scenario first", async ({
    page,
  }) => {
    const scenario = {
      firstYear: 2025,
      lastYear: 2030,
      startingBalance: 0,
      people: [],
    };
    await createScenario(page, { ...scenario, name: "First" });
    await expect(page.getByRole("heading", { name: "First" })).toBeVisible();
    const firstUrl = page.url();
    await createScenario(page, { ...scenario, name: "Second" });
    await expect(page.getByRole("heading", { name: "Second" })).toBeVisible();

    await page.goto("/scenarios");
    await expect(page.getByRole("listitem")).toHaveText(["Second", "First"]);

    await page.goto(`${firstUrl}/household`);
    await page.getByLabel("Scenario name").fill("First, renamed");
    await page.getByRole("button", { name: "Save Scenario" }).click();
    await expect(
      page.getByRole("heading", { name: "First, renamed" }),
    ).toBeVisible();

    await page.goto("/scenarios");
    await expect(page.getByRole("listitem")).toHaveText([
      "First, renamed",
      "Second",
    ]);
  });

  test("the owner can change the timeline, Starting Balance and People, and the Chart follows", async ({
    page,
  }) => {
    await createScenario(page, {
      name: "Retire Early",
      firstYear: 2025,
      lastYear: 2030,
      startingBalance: 1000,
      people: [{ name: "Alice", birthYear: 1960 }],
    });
    await page.getByRole("link", { name: "Edit Household" }).click();

    await page.getByLabel("First Year").fill("2026");
    await page.getByLabel("Last Year").fill("2027");
    await page.getByLabel("Starting Balance").fill("2000");
    await page.getByRole("button", { name: "Save Scenario" }).click();
    await expectAges(page, "Alice", [66, 67]);

    await page.getByLabel("Name of Alice").fill("Alicia");
    await page.getByLabel("Birth year of Alice").fill("1950");
    await page.getByRole("button", { name: "Save Alice" }).click();
    await expectAges(page, "Alicia", [76, 77]);

    await page.getByLabel("New Person's name").fill("Bob");
    await page.getByLabel("New Person's birth year").fill("1970");
    await page.getByRole("button", { name: "Add Person" }).click();
    await expectAges(page, "Bob", [56, 57]);

    await page.getByRole("button", { name: "Remove Alicia" }).click();
    await expect(ages(page, "Alicia")).toHaveCount(0);
    await expect(ages(page, "Bob")).toBeVisible();

    await page.getByRole("link", { name: "Retire Early" }).click();
    const balance = page.getByRole("region", { name: "Balance" });
    await expect(
      balance.getByRole("img", { name: /^Balance in / }),
    ).toHaveCount(2);
    await expect(
      balance.getByRole("img", { name: "Balance in 2026: 2,000" }),
    ).toBeVisible();
    await expect(
      balance.getByRole("img", { name: "Balance in 2027: 2,000" }),
    ).toBeVisible();
  });

  test("invalid input is rejected with a message", async ({ page }) => {
    await createScenario(page, {
      name: " ",
      firstYear: 2030,
      lastYear: 2025,
      startingBalance: 0,
      people: [],
    });

    await expect(page).toHaveURL("/scenarios/new");
    await expect(page.getByText("Name is required")).toBeVisible();
    await expect(
      page.getByText("Last Year can't be before First Year"),
    ).toBeVisible();

    await page.goto("/scenarios");
    await expect(page.getByText("No Scenarios yet")).toBeVisible();
  });

  test("editing one Scenario's Household leaves another Scenario unchanged", async ({
    page,
  }) => {
    const household = {
      firstYear: 2025,
      lastYear: 2026,
      startingBalance: 0,
      people: [{ name: "Alice", birthYear: 1960 }],
    };
    await createScenario(page, { ...household, name: "Original" });
    await expect(page.getByRole("heading", { name: "Original" })).toBeVisible();
    const originalUrl = page.url();
    await createScenario(page, { ...household, name: "What-if" });
    await expect(page.getByRole("heading", { name: "What-if" })).toBeVisible();

    await page.getByRole("link", { name: "Edit Household" }).click();
    await page.getByLabel("Birth year of Alice").fill("1950");
    await page.getByRole("button", { name: "Save Alice" }).click();
    await expectAges(page, "Alice", [75, 76]);

    await page.goto(originalUrl);
    await expectAges(page, "Alice", [65, 66]);
  });
});

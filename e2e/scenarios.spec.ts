import type { Page } from "@playwright/test";
import { expect, test } from "@playwright/test";

import { deleteUserByEmail, loginAsNewUser, testEmail } from "./helpers";

// A new Scenario's timeline starts at "Now", this Year.
const THIS_YEAR = new Date().getFullYear();

/** Fills in and submits the New Scenario form. */
async function createScenario(
  page: Page,
  {
    name,
    startingBalance,
    people,
  }: {
    name: string;
    startingBalance: number;
    people: { name: string; birthYear: number; deathYear: number }[];
  },
) {
  await page.goto("/scenarios");
  await page.getByRole("link", { name: "New Scenario" }).click();
  await page.getByLabel("Scenario name").fill(name);
  await page.getByLabel("Starting Balance").fill(String(startingBalance));
  for (const [index, person] of people.entries()) {
    const n = index + 1;
    if (n > 1) await page.getByRole("button", { name: "Add Person" }).click();
    await page.getByLabel(`Person ${n} name`).fill(person.name);
    await page
      .getByLabel(`Person ${n} birth year`)
      .fill(String(person.birthYear));
    await page
      .getByLabel(`Person ${n} death Year`)
      .fill(String(person.deathYear));
  }
  if (people.length === 0) {
    await page.getByRole("button", { name: "Remove Person 1" }).click();
  }
  await page.getByRole("button", { name: "Create Scenario" }).click();
}

/** A Person's ages in each Year from this Year for `years` Years. */
function agesFromNow(birthYear: number, years: number) {
  return Array.from({ length: years }, (_, i) => THIS_YEAR + i - birthYear);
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
      startingBalance: 50000,
      people: [
        { name: "Alice", birthYear: 1960, deathYear: THIS_YEAR + 3 },
        { name: "Bob", birthYear: 1962, deathYear: THIS_YEAR + 5 },
      ],
    });

    await expect(page).toHaveURL(/\/scenarios\/[^/]+$/);
    await expect(
      page.getByRole("heading", { name: "Retire Early" }),
    ).toBeVisible();
    // The timeline runs from this Year through Bob's death, the last.
    await expectAges(page, "Alice", agesFromNow(1960, 6));
    await expectAges(page, "Bob", agesFromNow(1962, 6));

    await page.goto("/scenarios");
    await expect(
      page.getByRole("link", { name: "Retire Early" }),
    ).toBeVisible();
  });

  test("the Scenario list shows the most recently updated Scenario first", async ({
    page,
  }) => {
    const scenario = {
      startingBalance: 0,
      people: [{ name: "Alice", birthYear: 1960, deathYear: THIS_YEAR + 5 }],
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

  test("the owner can change the Starting Balance and People, and the Chart follows", async ({
    page,
  }) => {
    await createScenario(page, {
      name: "Retire Early",
      startingBalance: 1000,
      people: [{ name: "Alice", birthYear: 1960, deathYear: THIS_YEAR }],
    });
    await page.getByRole("link", { name: "Edit Household" }).click();

    await page.getByLabel("Starting Balance").fill("2000");
    await page.getByRole("button", { name: "Save Scenario" }).click();
    await expectAges(page, "Alice", agesFromNow(1960, 1));

    await page.getByLabel("Name of Alice").fill("Alicia");
    await page.getByLabel("Birth year of Alice").fill("1950");
    await page.getByRole("button", { name: "Save Alice" }).click();
    await expectAges(page, "Alicia", agesFromNow(1950, 1));

    // Bob dies a Year later than Alicia, so the timeline grows by a Year.
    await page.getByLabel("New Person's name").fill("Bob");
    await page.getByLabel("New Person's birth year").fill("1970");
    await page
      .getByLabel("New Person's death Year")
      .fill(String(THIS_YEAR + 1));
    await page.getByRole("button", { name: "Add Person" }).click();
    await expectAges(page, "Bob", agesFromNow(1970, 2));
    await expectAges(page, "Alicia", agesFromNow(1950, 2));

    await page.getByRole("button", { name: "Remove Alicia" }).click();
    await expect(ages(page, "Alicia")).toHaveCount(0);
    await expect(ages(page, "Bob")).toBeVisible();

    // The Balance panel stays in view, and up to date, beside the editor.
    await expect(page.getByLabel("Scenario name")).toBeVisible();
    const balance = page.getByRole("region", { name: "Balance" });
    await expect(
      balance.getByRole("img", { name: /^Balance in / }),
    ).toHaveCount(2);
    for (const year of [THIS_YEAR, THIS_YEAR + 1]) {
      await expect(
        balance.getByRole("img", { name: `Balance in ${year}: 2,000` }),
      ).toBeVisible();
    }
  });

  test("removing the last Person is refused, since the timeline runs through a death", async ({
    page,
  }) => {
    await createScenario(page, {
      name: "Alone",
      startingBalance: 0,
      people: [{ name: "Alice", birthYear: 1960, deathYear: THIS_YEAR + 2 }],
    });
    await page.getByRole("link", { name: "Edit Household" }).click();

    await page.getByRole("button", { name: "Remove Alice" }).click();

    await expect(page.getByRole("alert")).toHaveText(
      "A Scenario has at least one Person, so the last can't be removed",
    );
    await expectAges(page, "Alice", agesFromNow(1960, 3));
  });

  test("moving a Person's Death Moment changes where the Chart ends", async ({
    page,
  }) => {
    await createScenario(page, {
      name: "Retire Early",
      startingBalance: 0,
      people: [{ name: "Alice", birthYear: 1960, deathYear: THIS_YEAR + 2 }],
    });
    const axis = page.getByRole("list", { name: "Years" });
    await expect(axis.getByRole("listitem").last()).toHaveAttribute(
      "data-year",
      String(THIS_YEAR + 2),
    );

    const aliceDies = page
      .getByRole("region", { name: "Moments" })
      .getByRole("listitem", { name: "Alice dies", exact: true });
    await aliceDies.getByLabel("Year").fill(String(THIS_YEAR + 4));
    await aliceDies.getByLabel("Year").press("Enter");

    await expect(axis.getByRole("listitem").last()).toHaveAttribute(
      "data-year",
      String(THIS_YEAR + 4),
    );
    await expectAges(page, "Alice", agesFromNow(1960, 5));
  });

  test('moving "Now" or the last Death Moment so that "Last Person dies" comes before "Now" is refused with the reason', async ({
    page,
  }) => {
    await createScenario(page, {
      name: "Retire Early",
      startingBalance: 0,
      people: [{ name: "Alice", birthYear: 1960, deathYear: THIS_YEAR + 2 }],
    });
    const axis = page.getByRole("list", { name: "Years" });
    const moments = page.getByRole("region", { name: "Moments" });
    const lastYearOnAxis = () =>
      expect(axis.getByRole("listitem").last()).toHaveAttribute(
        "data-year",
        String(THIS_YEAR + 2),
      );
    await lastYearOnAxis();

    const now = moments.getByRole("listitem", { name: "Now", exact: true });
    await now.getByLabel("Year").fill(String(THIS_YEAR + 3));
    await now.getByLabel("Year").press("Enter");
    await expect(now.getByRole("alert")).toHaveText(
      `"Last Person dies" (${THIS_YEAR + 2}) can't come before "Now" (${THIS_YEAR + 3}): the timeline runs at "Now" through "Last Person dies"`,
    );

    const aliceDies = moments.getByRole("listitem", {
      name: "Alice dies",
      exact: true,
    });
    await aliceDies.getByLabel("Year").fill(String(THIS_YEAR - 1));
    await aliceDies.getByLabel("Year").press("Enter");
    await expect(aliceDies.getByRole("alert")).toContainText(
      `"Last Person dies" (${THIS_YEAR - 1}) can't come before "Now"`,
    );
    await lastYearOnAxis();
  });

  test("a new Scenario whose People all die before this Year is refused with the reason", async ({
    page,
  }) => {
    await createScenario(page, {
      name: "Too late",
      startingBalance: 0,
      people: [{ name: "Alice", birthYear: 1940, deathYear: THIS_YEAR - 1 }],
    });

    await expect(page).toHaveURL("/scenarios/new");
    await expect(page.getByRole("alert")).toHaveText(
      `"Last Person dies" (${THIS_YEAR - 1}) can't come before "Now" (${THIS_YEAR}): the timeline runs at "Now" through "Last Person dies"`,
    );
    await page.goto("/scenarios");
    await expect(page.getByText("No Scenarios yet")).toBeVisible();
  });

  test("invalid input is rejected with a message", async ({ page }) => {
    await createScenario(page, {
      name: " ",
      startingBalance: 0,
      people: [],
    });

    await expect(page).toHaveURL("/scenarios/new");
    await expect(page.getByText("Name is required")).toBeVisible();
    await expect(
      page.getByText("A Scenario needs at least one Person"),
    ).toBeVisible();

    await page.goto("/scenarios");
    await expect(page.getByText("No Scenarios yet")).toBeVisible();
  });

  test("editing one Scenario's Household leaves another Scenario unchanged", async ({
    page,
  }) => {
    const household = {
      startingBalance: 0,
      people: [{ name: "Alice", birthYear: 1960, deathYear: THIS_YEAR + 1 }],
    };
    await createScenario(page, { ...household, name: "Original" });
    await expect(page.getByRole("heading", { name: "Original" })).toBeVisible();
    const originalUrl = page.url();
    await createScenario(page, { ...household, name: "What-if" });
    await expect(page.getByRole("heading", { name: "What-if" })).toBeVisible();

    await page.getByRole("link", { name: "Edit Household" }).click();
    await page.getByLabel("Birth year of Alice").fill("1950");
    await page.getByRole("button", { name: "Save Alice" }).click();
    await expectAges(page, "Alice", agesFromNow(1950, 2));

    await page.goto(originalUrl);
    await expectAges(page, "Alice", agesFromNow(1960, 2));
  });
});

import type { Page } from "@playwright/test";
import { expect, test } from "@playwright/test";

import {
  createScenarioWithMoment,
  deleteUserByEmail,
  loginAsNewUser,
  testEmail,
} from "./helpers";

// The Chart's timeline starts in 2024, so 2024 is grid column 1.
const FIRST_YEAR = 2024;

/** The first Year the Chart draws a Stream's line from. */
async function firstYearOnChart(page: Page, streamId: string) {
  // The line sits inside the element spanning the Stream's grid columns.
  const span = page
    .getByRole("listitem")
    .filter({ has: page.locator(`a[href$="/streams/${streamId}"]`) })
    .getByTestId("stream-line")
    .locator("..");
  const column = await span.evaluate((el) => el.style.gridColumnStart);
  return Number(column) + FIRST_YEAR - 1;
}

function momentRow(page: Page, name: string) {
  return page
    .getByRole("region", { name: "Moments" })
    .getByRole("listitem", { name, exact: true });
}

test.describe("Moments panel", () => {
  let email: string;
  let scenarioId: string;
  let streamId: string;
  let momentId: string;

  test.beforeEach(async ({ context }) => {
    email = testEmail();
    await loginAsNewUser(context, email);
    const seeded = await createScenarioWithMoment(email);
    scenarioId = seeded.scenario.id;
    streamId = seeded.stream.id;
    momentId = seeded.moment.id;
  });

  test.afterEach(async () => {
    await deleteUserByEmail(email);
  });

  test("lists each Moment with its name and Year", async ({ page }) => {
    await page.goto(`/scenarios/${scenarioId}`);
    const row = momentRow(page, "Bob retires");
    await expect(row.getByLabel("Name")).toHaveValue("Bob retires");
    await expect(row.getByLabel("Year")).toHaveValue("2027");
  });

  test("moving a Moment's Year moves the Stream anchored to it", async ({
    page,
  }) => {
    await page.goto(`/scenarios/${scenarioId}`);
    expect(await firstYearOnChart(page, streamId)).toBe(2027);

    const row = momentRow(page, "Bob retires");
    await row.getByLabel("Year").fill("2025");
    await row.getByLabel("Year").press("Enter");

    await expect.poll(() => firstYearOnChart(page, streamId)).toBe(2025);
    await page.reload();
    expect(await firstYearOnChart(page, streamId)).toBe(2025);
  });

  test("a Moment nothing uses can be deleted", async ({ page }) => {
    await page.goto(`/scenarios/${scenarioId}`);
    const add = page
      .getByRole("region", { name: "Moments" })
      .getByRole("form", { name: "Add a Moment" });
    await add.getByLabel("Name").fill("Alice retires");
    await add.getByLabel("Year").fill("2029");
    await add.getByRole("button", { name: "Add Moment" }).click();
    await expect(momentRow(page, "Alice retires")).toBeVisible();

    await momentRow(page, "Alice retires")
      .getByRole("button", { name: "Delete" })
      .click();

    await expect(momentRow(page, "Alice retires")).toHaveCount(0);
    await page.reload();
    await expect(momentRow(page, "Alice retires")).toHaveCount(0);
    await expect(momentRow(page, "Bob retires")).toBeVisible();
  });

  test("the owner can add, rename and recolor a Moment", async ({ page }) => {
    await page.goto(`/scenarios/${scenarioId}`);
    const moments = page.getByRole("region", { name: "Moments" });
    const add = moments.getByRole("form", { name: "Add a Moment" });
    await add.getByLabel("Name").fill("Alice retires");
    await add.getByLabel("Year").fill("2029");
    await add.getByLabel("Color").selectOption("RED");
    await add.getByRole("button", { name: "Add Moment" }).click();

    const row = momentRow(page, "Alice retires");
    await expect(row.getByLabel("Year")).toHaveValue("2029");
    await expect(row.getByLabel("Color")).toHaveValue("RED");

    await row.getByLabel("Name").fill("Alice stops work");
    await row.getByLabel("Color").selectOption("GREEN");
    // Saving posts through a fetcher with no navigation; reloading before its
    // response lands could read the Moment from before the save.
    const saved = page.waitForResponse(
      (response) =>
        response.request().method() === "POST" &&
        new URL(response.url()).pathname.includes("/moments") &&
        response.ok(),
    );
    await row.getByRole("button", { name: "Save" }).click();
    await saved;

    await page.reload();
    const renamed = momentRow(page, "Alice stops work");
    await expect(renamed.getByLabel("Name")).toHaveValue("Alice stops work");
    await expect(renamed.getByLabel("Color")).toHaveValue("GREEN");
  });

  test("a Moment change from anyone but the owner is refused as not found", async ({
    browser,
    page,
    baseURL,
  }) => {
    const otherEmail = testEmail();
    const other = await browser.newContext();
    await loginAsNewUser(other, otherEmail);
    const otherPage = await other.newPage();
    try {
      const response = await otherPage.request.post(
        `/scenarios/${scenarioId}/moments`,
        {
          form: { intent: "delete", momentId },
          headers: { Origin: baseURL ?? "" },
        },
      );
      expect(response.status()).toBe(404);
    } finally {
      await other.close();
      await deleteUserByEmail(otherEmail);
    }

    await page.goto(`/scenarios/${scenarioId}`);
    await expect(momentRow(page, "Bob retires")).toBeVisible();
  });

  test("a Moment's Year must be between 1900 and 2200", async ({ page }) => {
    await page.goto(`/scenarios/${scenarioId}`);
    const row = momentRow(page, "Bob retires");
    for (const year of ["1899", "2201"]) {
      await row.getByLabel("Year").fill(year);
      await row.getByRole("button", { name: "Save" }).click();
      await expect(row.getByRole("alert")).toHaveText(
        "Year must be between 1900 and 2200",
      );
    }
    await page.reload();
    await expect(row.getByLabel("Year")).toHaveValue("2027");
  });
});

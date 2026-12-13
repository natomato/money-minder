import { faker } from "@faker-js/faker";
import type { Page } from "@playwright/test";
import { expect, test } from "@playwright/test";

import {
  createScenarioWithCalculatedMoment,
  createScenarioWithMoment,
  deleteUserByEmail,
  loginAsNewUser,
} from "./helpers";

function testEmail() {
  return `${faker.internet.username()}-${Date.now()}@example.com`;
}

// The Chart's timeline starts in 2024, so 2024 is grid column 1.
const FIRST_YEAR = 2024;

function streamOnChart(page: Page, streamId: string) {
  return page
    .getByRole("listitem")
    .filter({ has: page.locator(`a[href$="/streams/${streamId}"]`) });
}

/** The first Year the Chart draws a Stream's line from. */
async function firstYearOnChart(page: Page, streamId: string) {
  // The line sits inside the element spanning the Stream's grid columns.
  const span = streamOnChart(page, streamId)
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

async function deleteMoment(page: Page, name: string) {
  await momentRow(page, name).getByRole("button", { name: "Delete" }).click();
  await expect(momentRow(page, name)).toHaveCount(0);
}

test.describe("Calculated Moments", () => {
  let email: string;

  test.beforeEach(async ({ context }) => {
    email = testEmail();
    await loginAsNewUser(context, email);
  });

  test.afterEach(async () => {
    await deleteUserByEmail(email);
  });

  test("a Calculated Moment shows its Year read-only with its rule, and moves its Streams when a source moves", async ({
    page,
  }) => {
    const { scenario, stream } =
      await createScenarioWithCalculatedMoment(email);
    await page.goto(`/scenarios/${scenario.id}`);

    const row = momentRow(page, "First Person dies");
    await expect(row.getByRole("status", { name: "Year" })).toHaveText("2026");
    await expect(row.getByRole("spinbutton", { name: "Year" })).toHaveCount(0);
    await expect(row).toContainText("earliest of Bob dies, Alice dies");
    expect(await firstYearOnChart(page, stream.id)).toBe(2026);

    // Drawn as an open circle in the list, on the axis and on the end-cap
    // of the Stream anchored to it.
    await expect(row.locator("[data-calculated]")).toHaveCount(1);
    await expect(
      page
        .getByRole("list", { name: "Years" })
        .getByRole("img", { name: "First Person dies, 2026" }),
    ).toHaveAttribute("data-calculated", "true");
    await expect(
      streamOnChart(page, stream.id).locator('[data-side="start"]'),
    ).toHaveAttribute("data-end-cap", "calculated-moment");

    const bob = momentRow(page, "Bob dies");
    await bob.getByLabel("Year").fill("2029");
    await bob.getByLabel("Year").press("Enter");

    await expect(row.getByRole("status", { name: "Year" })).toHaveText("2028");
    await expect.poll(() => firstYearOnChart(page, stream.id)).toBe(2028);
  });

  test("the owner can create a Calculated Moment from Moments with a fixed Year", async ({
    page,
  }) => {
    const { scenario } = await createScenarioWithMoment(email);
    await page.goto(`/scenarios/${scenario.id}`);

    const add = page
      .getByRole("region", { name: "Moments" })
      .getByRole("form", { name: "Add a Moment" });
    await add.getByLabel("Name").fill("Alice retires");
    await add.getByLabel("Year").fill("2029");
    await add.getByRole("button", { name: "Add Moment" }).click();
    await expect(momentRow(page, "Alice retires")).toBeVisible();

    await add.getByLabel("Name").fill("Last retirement");
    await add.getByLabel("Rule").selectOption("latest");
    await add.getByLabel("Bob retires").check();
    await add.getByLabel("Alice retires").check();
    await add.getByRole("button", { name: "Add Moment" }).click();

    const row = momentRow(page, "Last retirement");
    await expect(row.getByRole("status", { name: "Year" })).toHaveText("2029");
    await expect(row).toContainText("latest of Bob retires, Alice retires");

    await row.getByLabel("Rule").selectOption("earliest");
    await row.getByRole("button", { name: "Save" }).click();
    await expect(row.getByRole("status", { name: "Year" })).toHaveText("2027");
  });

  test("deleting a source removes it from the Calculated Moment", async ({
    page,
  }) => {
    const { scenario, stream } =
      await createScenarioWithCalculatedMoment(email);
    await page.goto(`/scenarios/${scenario.id}`);

    await deleteMoment(page, "Bob dies");

    const row = momentRow(page, "First Person dies");
    await expect(row).toContainText("earliest of Alice dies");
    await expect(row.getByRole("status", { name: "Year" })).toHaveText("2028");
    // The Stream anchored to the Calculated Moment follows its new Year.
    await expect.poll(() => firstYearOnChart(page, stream.id)).toBe(2028);
  });

  test("deleting the only source keeps the Calculated Moment and its Streams at the same Year", async ({
    page,
  }) => {
    const { scenario, stream } = await createScenarioWithCalculatedMoment(
      email,
      ["Alice dies"],
    );
    await page.goto(`/scenarios/${scenario.id}`);
    expect(await firstYearOnChart(page, stream.id)).toBe(2028);

    await deleteMoment(page, "Alice dies");

    // It is now a Moment with a fixed Year, at the Year it had.
    const row = momentRow(page, "First Person dies");
    await expect(row.getByLabel("Year", { exact: true })).toHaveValue("2028");
    await page.reload();
    await expect(row.getByLabel("Year", { exact: true })).toHaveValue("2028");
    expect(await firstYearOnChart(page, stream.id)).toBe(2028);

    // Its Streams stay anchored to it: moving it moves them.
    await row.getByLabel("Year", { exact: true }).fill("2025");
    await row.getByLabel("Year", { exact: true }).press("Enter");
    await expect.poll(() => firstYearOnChart(page, stream.id)).toBe(2025);
  });
});

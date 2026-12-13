import { faker } from "@faker-js/faker";
import type { Locator, Page } from "@playwright/test";
import { expect, test } from "@playwright/test";

import { prisma } from "~/db.server";

import { deleteUserByEmail, loginAsNewUser } from "./helpers";

function testEmail() {
  return `${faker.internet.username()}-${Date.now()}@example.com`;
}

/**
 * A Scenario from 2024 to 2033 with two People, one Moment, and Streams whose
 * ends are set every possible way, plus one Invalid Stream.
 */
async function createLayoutScenario(ownerId: string) {
  const scenario = await prisma.scenario.create({
    data: {
      name: `Chart Layout ${Date.now()}`,
      firstYear: 2024,
      lastYear: 2033,
      startingBalance: 10000,
      ownerId,
      people: {
        create: [
          { name: "Alice", birthYear: 1960 },
          { name: "Bob", birthYear: 1962 },
        ],
      },
    },
  });
  const scenarioId = scenario.id;
  const bobRetires = await prisma.moment.create({
    data: { name: "Bob retires", year: 2027, color: "RED", scenarioId },
  });
  await prisma.stream.createMany({
    data: [
      // Starts at a Year, stops at a Moment.
      {
        name: "Salary",
        direction: "income",
        amountPerYear: 30000,
        color: "SKY_BLUE",
        startKind: "year",
        startYear: 2024,
        stopKind: "moment",
        stopMomentId: bobRetires.id,
        scenarioId,
      },
      // Starts at a Moment, stops after a Length.
      {
        name: "Pension",
        direction: "income",
        amountPerYear: 10000,
        color: "PURPLE",
        startKind: "moment",
        startMomentId: bobRetires.id,
        stopKind: "length",
        stopLength: 3,
        scenarioId,
      },
      // Year to Year; large enough to take the Balance below zero.
      {
        name: "Rent",
        direction: "expense",
        amountPerYear: 25000,
        color: "ORANGE",
        startKind: "year",
        startYear: 2024,
        stopKind: "year",
        stopYear: 2033,
        scenarioId,
      },
      // Stops before it starts: an Invalid Stream.
      {
        name: "Broken Lease",
        direction: "expense",
        amountPerYear: 5000,
        color: "GREEN",
        startKind: "year",
        startYear: 2030,
        stopKind: "year",
        stopYear: 2026,
        scenarioId,
      },
    ],
  });
  return scenario;
}

async function box(locator: Locator) {
  const b = await locator.boundingBox();
  if (!b) throw new Error("element has no bounding box");
  return { ...b, centerX: b.x + b.width / 2, right: b.x + b.width };
}

/** The background color a palette class gives, as the browser computes it. */
function paletteBackground(page: Page, className: string) {
  return page.evaluate((className) => {
    const probe = document.createElement("span");
    probe.className = className;
    document.body.append(probe);
    const color = getComputedStyle(probe).backgroundColor;
    probe.remove();
    return color;
  }, className);
}

function stream(page: Page, name: string) {
  return page.getByRole("listitem").filter({ hasText: name });
}

function yearOnAxis(page: Page, year: number) {
  return page
    .getByRole("list", { name: "Years" })
    .locator(`[data-year="${year}"]`);
}

test.describe("the Chart", () => {
  let userEmail: string | undefined;
  let scenarioId: string;

  test.beforeEach(async ({ page, context }) => {
    userEmail = testEmail();
    const user = await loginAsNewUser(context, userEmail);
    scenarioId = (await createLayoutScenario(user.id)).id;
    await page.setViewportSize({ width: 1400, height: 1000 });
    await page.goto(`/scenarios/${scenarioId}`);
  });

  test.afterEach(async () => {
    if (userEmail) {
      await deleteUserByEmail(userEmail);
      userEmail = undefined;
    }
  });

  test("shows Income Streams above the Year axis and Expense Streams below, named at their right end in their color", async ({
    page,
  }) => {
    const axis = await box(page.getByRole("list", { name: "Years" }));
    const income = page.getByRole("list", { name: "Income Streams" });
    const expenses = page.getByRole("list", { name: "Expense Streams" });
    await expect(income.getByText("Salary")).toBeVisible();
    await expect(expenses.getByText("Rent")).toBeVisible();
    expect(
      (await box(income)).y + (await box(income)).height,
    ).toBeLessThanOrEqual(axis.y + 1);
    expect((await box(expenses)).y).toBeGreaterThanOrEqual(
      axis.y + axis.height - 1,
    );

    const line = stream(page, "Salary").getByTestId("stream-line");
    const name = stream(page, "Salary").getByRole("link", { name: "Salary" });
    const lineBox = await box(line);
    const nameBox = await box(name);
    expect(nameBox.x).toBeGreaterThanOrEqual(lineBox.right - 1);
    expect(nameBox.x).toBeLessThan(lineBox.right + 40);

    const lineColor = await line.evaluate(
      (el) => getComputedStyle(el).backgroundColor,
    );
    const nameColor = await name.evaluate((el) => getComputedStyle(el).color);
    expect(nameColor).toBe(lineColor);
  });

  test("shows every Moment as a dot in its color on the Year axis at its Year", async ({
    page,
  }) => {
    const dot = page
      .getByRole("list", { name: "Years" })
      .getByRole("img", { name: "Bob retires, 2027" });
    await expect(dot).toBeVisible();
    const dotBox = await box(dot);
    const year = await box(yearOnAxis(page, 2027));
    expect(dotBox.centerX).toBeGreaterThan(year.x);
    expect(dotBox.centerX).toBeLessThan(year.right);
    const dotColor = await dot.evaluate(
      (el) => getComputedStyle(el).backgroundColor,
    );
    expect(dotColor).toBe(await paletteBackground(page, "bg-red-500"));
  });

  test("caps each end of a Stream by how it is set: a Moment-colored dot, a square block, or nothing for a Length", async ({
    page,
  }) => {
    const dot = page.getByRole("img", { name: "Bob retires, 2027" });
    const momentColor = await dot.evaluate(
      (el) => getComputedStyle(el).backgroundColor,
    );

    const salary = stream(page, "Salary");
    const salaryStart = salary.locator('[data-side="start"]');
    const salaryStop = salary.locator('[data-side="stop"]');
    await expect(salaryStart).toHaveAttribute("data-end-cap", "year");
    await expect(salaryStop).toHaveAttribute("data-end-cap", "moment");
    expect(
      await salaryStop.evaluate((el) => getComputedStyle(el).backgroundColor),
    ).toBe(momentColor);
    const square = await box(salaryStart);
    expect(square.width).toBeCloseTo(square.height, 0);
    expect(
      await salaryStart.evaluate((el) => getComputedStyle(el).borderRadius),
    ).toBe("0px");

    const pension = stream(page, "Pension");
    await expect(pension.locator('[data-side="start"]')).toHaveAttribute(
      "data-end-cap",
      "moment",
    );
    await expect(pension.locator('[data-side="stop"]')).toHaveCount(0);
  });

  test("shows an Invalid Stream, marked as invalid", async ({ page }) => {
    const broken = stream(page, "Broken Lease");
    await expect(
      broken.getByRole("link", { name: "Broken Lease" }),
    ).toBeVisible();
    await expect(broken.getByTestId("stream-line")).toBeVisible();
    await expect(broken.getByText("Invalid")).toBeVisible();
    await expect(stream(page, "Rent").getByText("Invalid")).toHaveCount(0);
  });

  test("shows one labelled row of ages per Person beneath the Year axis", async ({
    page,
  }) => {
    const axis = await box(page.getByRole("list", { name: "Years" }));
    const alice = page.getByRole("list", { name: "Alice's age" });
    const bob = page.getByRole("list", { name: "Bob's age" });
    await expect(alice.getByText("Alice", { exact: true })).toBeVisible();
    await expect(alice.locator('[data-year="2024"]')).toHaveText("64");
    await expect(alice.locator('[data-year="2033"]')).toHaveText("73");
    await expect(bob.locator('[data-year="2030"]')).toHaveText("68");
    const aliceBox = await box(alice);
    expect(aliceBox.y).toBeGreaterThanOrEqual(axis.y + axis.height - 1);
    expect((await box(bob)).y).toBeGreaterThanOrEqual(
      aliceBox.y + aliceBox.height - 1,
    );
    const bobBox = await box(bob);
    const expenses = await box(
      page.getByRole("list", { name: "Expense Streams" }),
    );
    expect(expenses.y).toBeGreaterThanOrEqual(bobBox.y + bobBox.height - 1);

    const age = await box(alice.locator('[data-year="2030"]'));
    const year = await box(yearOnAxis(page, 2030));
    expect(age.centerX).toBeCloseTo(year.centerX, 0);
  });

  test("shows the Balance as a bar per Year, going below zero, with Income and Expense lines", async ({
    page,
  }) => {
    const panel = page.getByRole("region", { name: "Balance" });
    await expect(
      panel.getByRole("heading", { name: "Balance", exact: true }),
    ).toBeVisible();
    await expect(page.getByText("Balance Sheet")).toHaveCount(0);
    await expect(panel.getByRole("list", { name: "Legend" })).toHaveText(
      ["Balance", "Income", "Expense"].join(""),
    );

    // 10,000 Starting Balance; +5,000 a Year to 2026, +15,000 in 2027, then -15,000 a Year.
    const zero = await box(panel.getByTestId("zero-line"));
    const peak = panel.getByRole("img", { name: "Balance in 2027: 40,000" });
    const lowest = panel.getByRole("img", { name: "Balance in 2033: -90,000" });
    const peakBox = await box(peak);
    const lowestBox = await box(lowest);
    expect(peakBox.y + peakBox.height).toBeCloseTo(zero.y, 0);
    expect(lowestBox.y).toBeCloseTo(zero.y, 0);
    expect(lowestBox.height).toBeGreaterThan(peakBox.height * 2);

    await expect(panel.locator('[data-series="income"]')).toHaveAttribute(
      "points",
      /.+/,
    );
    await expect(panel.locator('[data-series="expense"]')).toHaveAttribute(
      "points",
      /.+/,
    );
  });

  test("lines the Streams panel, ages and Balance panel up Year by Year", async ({
    page,
  }) => {
    const panel = page.getByRole("region", { name: "Balance" });
    for (const year of [2024, 2029, 2033]) {
      const onAxis = await box(yearOnAxis(page, year));
      const bar = await box(panel.locator(`[data-year="${year}"]`));
      expect(bar.x).toBeCloseTo(onAxis.x, 0);
      expect(bar.width).toBeCloseTo(onAxis.width, 0);
    }
    // Salary runs 2024 to 2027: its line starts and stops in those columns.
    const salary = await box(
      stream(page, "Salary").getByTestId("stream-line").locator(".."),
    );
    expect(salary.x).toBeCloseTo((await box(yearOnAxis(page, 2024))).x, 0);
    expect(salary.right).toBeCloseTo(
      (await box(yearOnAxis(page, 2027))).right,
      0,
    );
  });
});

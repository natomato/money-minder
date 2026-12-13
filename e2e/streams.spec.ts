import type { Page } from "@playwright/test";
import { expect, test } from "@playwright/test";

import { prisma } from "~/db.server";

import {
  createDemoScenario,
  createScenarioWithCalculatedMoment,
  createScenarioWithMoment,
  deleteUserByEmail,
  loginAsNewUser,
  testEmail,
} from "./helpers";

// The Chart's timeline starts in 2024, so 2024 is grid column 1.
const FIRST_YEAR = 2024;

/** The Chart's row for a Stream, found by its name. */
function streamRow(page: Page, name: string) {
  return page
    .getByRole("region", { name: "Streams" })
    .getByRole("listitem")
    .filter({ has: page.getByRole("link", { name, exact: true }) });
}

/** The first and last Year the Chart draws a Stream's line across. */
async function yearsOnChart(page: Page, name: string) {
  const span = streamRow(page, name).getByTestId("stream-line").locator("..");
  const { start, end } = await span.evaluate((el) => ({
    start: Number(el.style.gridColumnStart),
    end: Number(el.style.gridColumnEnd),
  }));
  return [start + FIRST_YEAR - 1, end + FIRST_YEAR - 2];
}

/**
 * Waits until the page has loaded its scripts, so the editor reacts to input
 * (typing into it before then is lost when React takes over the page).
 */
async function untilInteractive(page: Page) {
  await page.waitForLoadState("networkidle");
}

function editor(page: Page) {
  return page.getByRole("region", { name: "Stream editor" });
}

function startOrStop(page: Page, which: "Start" | "Stop") {
  return editor(page).getByRole("group", { name: which, exact: true });
}

test.describe("Stream editor", () => {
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

  test("the owner adds a Stream anchored to a Moment", async ({ page }) => {
    await page.goto(`/scenarios/${scenarioId}`);
    await page.getByRole("link", { name: "Add Stream" }).click();
    await expect(page).toHaveURL(`/scenarios/${scenarioId}/streams/new`);
    await untilInteractive(page);

    await editor(page).getByLabel("Name").fill("Care costs");
    await editor(page).getByLabel("Income or Expense").selectOption("expense");
    await editor(page).getByLabel("Amount", { exact: true }).fill("20000");
    const start = startOrStop(page, "Start");
    await start.getByRole("radio", { name: "Moment" }).check();
    await start
      .getByLabel("Start Moment")
      .selectOption({ label: "Bob retires (2027)" });
    const stop = startOrStop(page, "Stop");
    await stop.getByRole("radio", { name: "Length" }).check();
    await stop.getByLabel("Stop Length").fill("3");
    await editor(page).getByRole("button", { name: "Save" }).click();

    await expect(page).toHaveURL(`/scenarios/${scenarioId}`);
    const expenses = page.getByRole("list", { name: "Expense Streams" });
    await expect(
      expenses.getByRole("link", { name: "Care costs" }),
    ).toBeVisible();
    expect(await yearsOnChart(page, "Care costs")).toEqual([2027, 2029]);
    await expect(
      streamRow(page, "Care costs").locator(
        '[data-end-cap="moment"][data-side="start"]',
      ),
    ).toHaveAttribute("title", "Bob retires");

    // Anchored to the Moment: moving the Moment moves the new Stream.
    const moment = page
      .getByRole("region", { name: "Moments" })
      .getByRole("listitem", { name: "Bob retires" });
    await moment.getByLabel("Year").fill("2025");
    await moment.getByLabel("Year").press("Enter");
    await expect
      .poll(() => yearsOnChart(page, "Care costs"))
      .toEqual([2025, 2027]);
  });

  test("an amount entered per month is stored and shown as 12 times per Year", async ({
    page,
  }) => {
    await page.goto(`/scenarios/${scenarioId}/streams/${streamId}`);
    await untilInteractive(page);
    await editor(page).getByLabel("Amount", { exact: true }).fill("1000");
    await editor(page).getByLabel("Amount per").selectOption("month");
    await editor(page).getByRole("button", { name: "Save" }).click();
    await expect(editor(page).getByRole("status")).toHaveText("Saved");

    await page.reload();
    await expect(
      editor(page).getByLabel("Amount", { exact: true }),
    ).toHaveValue("12000");
    await expect(editor(page).getByLabel("Amount per")).toHaveValue("year");
    await expect(page.getByText("$12,000 per Year")).toBeVisible();
  });

  test("the Chart previews a Stream's changes before they're saved", async ({
    page,
  }) => {
    await page.goto(`/scenarios/${scenarioId}/streams/${streamId}`);
    await untilInteractive(page);
    expect(await yearsOnChart(page, "Pension")).toEqual([2027, 2030]);
    const startCap = streamRow(page, "Pension").locator(
      '[data-end-cap][data-side="start"]',
    );
    await expect(startCap).toHaveAttribute("data-end-cap", "moment");

    const start = startOrStop(page, "Start");
    await start.getByRole("radio", { name: "Year" }).check();
    await start.getByLabel("Start Year").fill("2025");
    await expect
      .poll(() => yearsOnChart(page, "Pension"))
      .toEqual([2025, 2030]);
    // Previewed at the Moment saving would create for the typed Year.
    await expect(startCap).toHaveAttribute("data-end-cap", "moment");
    await expect(startCap).toHaveAttribute("title", "Pension starts");

    // The Balance panel previews it too, amount included.
    const balance = page.getByRole("region", { name: "Balance" });
    await expect(
      balance.getByRole("img", { name: "Balance in 2025: 10,000" }),
    ).toBeVisible();
    await editor(page).getByLabel("Amount", { exact: true }).fill("20000");
    await expect(
      balance.getByRole("img", { name: "Balance in 2025: 20,000" }),
    ).toBeVisible();

    await editor(page).getByLabel("Name").fill("Early pension");
    await expect(
      page.getByRole("region", { name: "Streams" }).getByRole("link", {
        name: "Early pension",
      }),
    ).toBeVisible();

    // Nothing was saved.
    await page.goto(`/scenarios/${scenarioId}`);
    expect(await yearsOnChart(page, "Pension")).toEqual([2027, 2030]);
    // A Balance of 0 is a bar of no height: there, but not visible.
    await expect(
      balance.getByRole("img", { name: "Balance in 2025: 0" }),
    ).toHaveCount(1);
  });

  test("a Stream can be anchored to a Calculated Moment, shown at its calculated Year", async ({
    page,
  }) => {
    const later = await createScenarioWithCalculatedMoment(email);
    await page.goto(
      `/scenarios/${later.scenario.id}/streams/${later.stream.id}`,
    );
    await untilInteractive(page);
    const startMoment = startOrStop(page, "Start").getByLabel("Start Moment");
    await expect(startMoment).toHaveValue(later.calculated.id);
    await expect(startMoment.locator("option:checked")).toHaveText(
      "First Person dies (calculated: 2026)",
    );

    const stop = startOrStop(page, "Stop");
    await stop.getByRole("radio", { name: "Moment" }).check();
    await stop
      .getByLabel("Stop Moment")
      .selectOption({ label: "Alice dies (2028)" });
    await editor(page).getByRole("button", { name: "Save" }).click();
    // "Care stops" was created for the Stream, which no longer uses it.
    await expect(editor(page).getByRole("status")).toHaveText(
      'Saved. Deleted the Moment "Care stops", which nothing else used',
    );
    expect(await yearsOnChart(page, "Care")).toEqual([2026, 2028]);
  });

  test("Length can be chosen for only one of Start and Stop", async ({
    page,
  }) => {
    await page.goto(`/scenarios/${scenarioId}/streams/${streamId}`);
    await untilInteractive(page);
    const start = startOrStop(page, "Start");
    const stop = startOrStop(page, "Stop");
    await expect(start.getByRole("radio", { name: "Length" })).toBeEnabled();

    await stop.getByRole("radio", { name: "Length" }).check();
    await expect(start.getByRole("radio", { name: "Length" })).toBeDisabled();

    await stop.getByRole("radio", { name: "Year" }).check();
    await expect(start.getByRole("radio", { name: "Length" })).toBeEnabled();
  });

  test("deleting a Stream deletes the Moments created for it and says so, keeping the user's own Moments", async ({
    page,
  }) => {
    await page.goto(`/scenarios/${scenarioId}/streams/${streamId}`);
    await untilInteractive(page);
    await editor(page).getByRole("button", { name: "Delete Stream" }).click();

    await expect(page).toHaveURL(/deletedMoment=Pension/);
    await expect(
      page.getByRole("region", { name: "Streams" }).getByRole("link", {
        name: "Pension",
      }),
    ).toHaveCount(0);
    // The Moments panel's Calculated Years are statuses too.
    await expect(
      page.getByRole("status").filter({ hasText: "Stream deleted" }),
    ).toHaveText(
      'Stream deleted. Deleted the Moment "Pension stops", which nothing else used',
    );
    const moments = page.getByRole("region", { name: "Moments" });
    await expect(
      moments.getByRole("listitem", { name: "Pension stops" }),
    ).toHaveCount(0);
    await expect(
      moments.getByRole("listitem", { name: "Bob retires" }),
    ).toBeVisible();
  });

  test("a typed Year sets a Stream's Endpoint to a new Moment, and moving that Moment moves the Stream", async ({
    page,
  }) => {
    await page.goto(`/scenarios/${scenarioId}/streams/${streamId}`);
    await untilInteractive(page);
    expect(await yearsOnChart(page, "Pension")).toEqual([2027, 2030]);

    const start = startOrStop(page, "Start");
    await start.getByRole("radio", { name: "Year" }).check();
    await start.getByLabel("Start Year").fill("2025");
    await editor(page).getByRole("button", { name: "Save" }).click();
    await expect(editor(page).getByRole("status")).toHaveText("Saved");

    await page.goto(`/scenarios/${scenarioId}`);
    expect(await yearsOnChart(page, "Pension")).toEqual([2025, 2030]);
    const pensionStarts = page
      .getByRole("region", { name: "Moments" })
      .getByRole("listitem", { name: "Pension starts" });
    await pensionStarts.getByLabel("Year").fill("2026");
    await pensionStarts.getByLabel("Year").press("Enter");
    await expect
      .poll(() => yearsOnChart(page, "Pension"))
      .toEqual([2026, 2030]);
  });

  test("switching a stop from through to until changes the Chart", async ({
    page,
  }) => {
    await page.goto(`/scenarios/${scenarioId}/streams/${streamId}`);
    await untilInteractive(page);
    expect(await yearsOnChart(page, "Pension")).toEqual([2027, 2030]);
    const stopChoice = startOrStop(page, "Stop").getByLabel(
      "Stop through or until",
    );
    await expect(stopChoice).toHaveValue("inclusive");

    await stopChoice.selectOption({ label: "until" });
    // The Chart previews the Stream stopping the Year before its Moment.
    await expect
      .poll(() => yearsOnChart(page, "Pension"))
      .toEqual([2027, 2029]);
    await editor(page).getByRole("button", { name: "Save" }).click();
    await expect(editor(page).getByRole("status")).toHaveText("Saved");

    await page.goto(`/scenarios/${scenarioId}/streams/${streamId}`);
    expect(await yearsOnChart(page, "Pension")).toEqual([2027, 2029]);
    await expect(
      startOrStop(page, "Stop").getByLabel("Stop through or until"),
    ).toHaveValue("exclusive");
  });

  test("a Stream can't be anchored to a Moment from another Scenario", async ({
    page,
    baseURL,
  }) => {
    const other = await createScenarioWithMoment(email);
    const response = await page.request.post(
      `/scenarios/${scenarioId}/streams/${streamId}`,
      {
        form: {
          ...streamForm(),
          startKind: "moment",
          startMoment: other.moment.id,
        },
        headers: { Origin: baseURL ?? "" },
      },
    );
    expect(response.status()).toBe(404);

    await page.goto(`/scenarios/${scenarioId}/streams/${streamId}`);
    await untilInteractive(page);
    await expect(
      startOrStop(page, "Start").getByLabel("Start Moment"),
    ).toHaveValue(momentId);
  });

  test("a Stream write with a Length at both ends is refused", async ({
    page,
    baseURL,
  }) => {
    const response = await page.request.post(
      `/scenarios/${scenarioId}/streams/new`,
      {
        form: {
          ...streamForm(),
          startKind: "length",
          startLength: "2",
          stopKind: "length",
          stopLength: "2",
        },
        headers: { Origin: baseURL ?? "" },
        maxRedirects: 0,
      },
    );
    expect(response.status()).toBe(400);
  });

  test("Stream changes from anyone but the owner are refused as not found", async ({
    browser,
    baseURL,
  }) => {
    const otherEmail = testEmail();
    const other = await browser.newContext();
    await loginAsNewUser(other, otherEmail);
    const otherPage = await other.newPage();
    const headers = { Origin: baseURL ?? "" };
    try {
      const add = await otherPage.request.post(
        `/scenarios/${scenarioId}/streams/new`,
        { form: streamForm(), headers, maxRedirects: 0 },
      );
      expect(add.status()).toBe(404);
      const remove = await otherPage.request.post(
        `/scenarios/${scenarioId}/streams/${streamId}`,
        { form: { intent: "delete" }, headers, maxRedirects: 0 },
      );
      expect(remove.status()).toBe(404);
    } finally {
      await other.close();
      await deleteUserByEmail(otherEmail);
    }
  });
});

test("a viewer of a shared Scenario sees no way to add a Stream", async ({
  browser,
  context,
}) => {
  const ownerEmail = testEmail();
  const viewerEmail = testEmail();
  try {
    await loginAsNewUser(context, ownerEmail);
    const scenario = await createDemoScenario(ownerEmail, "Shared Scenario");
    await prisma.scenario.update({
      where: { id: scenario.id },
      data: { shared: true },
    });
    const viewer = await browser.newContext();
    await loginAsNewUser(viewer, viewerEmail);
    const page = await viewer.newPage();
    await page.goto(`/scenarios/${scenario.id}`);
    await expect(page.getByRole("link", { name: "Salary" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Add Stream" })).toHaveCount(0);
    const editor = await page.goto(`/scenarios/${scenario.id}/streams/new`);
    expect(editor?.status()).toBe(404);
    await viewer.close();
  } finally {
    await deleteUserByEmail(ownerEmail);
    await deleteUserByEmail(viewerEmail);
  }
});

/** A complete, valid Stream as the editor posts it. */
function streamForm(): Record<string, string> {
  return {
    intent: "save",
    name: "Salary",
    color: "SKY_BLUE",
    direction: "income",
    amount: "1000",
    amountPer: "year",
    startKind: "year",
    startYear: "2024",
    stopKind: "year",
    stopYear: "2030",
  };
}

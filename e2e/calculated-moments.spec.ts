import type { Page } from "@playwright/test";
import { expect, test } from "@playwright/test";

import { prisma } from "~/db.server";

import {
  createScenarioWithCalculatedMoment,
  createScenarioWithMoment,
  deleteUserByEmail,
  loginAsNewUser,
  testEmail,
} from "./helpers";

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

  test("deleting a Moment used by a Stream is refused and shows the Stream's name", async ({
    page,
  }) => {
    const { scenario, stream } =
      await createScenarioWithCalculatedMoment(email);
    await page.goto(`/scenarios/${scenario.id}`);

    const row = momentRow(page, "First Person dies");
    await row.getByRole("button", { name: "Delete" }).click();

    await expect(row.getByRole("alert")).toContainText("in use");
    await expect(row.getByRole("list", { name: "Used by" })).toHaveText(
      "Stream: Care",
    );
    await page.reload();
    await expect(row).toBeVisible();
    expect(await firstYearOnChart(page, stream.id)).toBe(2026);
  });

  test("deleting a source of a Calculated Moment is refused and names the Calculated Moment", async ({
    page,
  }) => {
    const { scenario } = await createScenarioWithCalculatedMoment(email);
    await page.goto(`/scenarios/${scenario.id}`);

    const bob = momentRow(page, "Bob dies");
    await bob.getByRole("button", { name: "Delete" }).click();

    await expect(bob.getByRole("list", { name: "Used by" })).toHaveText(
      "Calculated Moment: First Person dies",
    );
    await expect(momentRow(page, "First Person dies")).toContainText(
      "earliest of Bob dies, Alice dies",
    );
  });

  test("a calculation the rules forbid is refused with a message saying why", async ({
    page,
    baseURL,
  }) => {
    const { scenario, calculated } = await createScenarioWithCalculatedMoment(
      email,
      ["Alice dies"],
    );
    const [alice, bob] = ["Alice dies", "Bob dies"].map(
      (name) => scenario.moments.find((m) => m.name === name)?.id ?? "",
    );
    const post = (form: Record<string, string | string[]>) => {
      const body = new URLSearchParams();
      for (const [key, value] of Object.entries(form)) {
        for (const v of [value].flat()) body.append(key, v);
      }
      return page.request.post(`/scenarios/${scenario.id}/moments`, {
        data: body.toString(),
        headers: {
          Origin: baseURL ?? "",
          "Content-Type": "application/x-www-form-urlencoded",
        },
      });
    };
    const calculation = { name: "Later", color: "RED", rule: "latest" };

    const offset = {
      name: "Sooner",
      color: "RED",
      rule: "offset",
      offsetYears: "2",
      offsetDirection: "before",
    };

    const refusals: [Record<string, string | string[]>, RegExp][] = [
      [
        { intent: "add", ...calculation, sourceId: calculated.id },
        /compares only Simple Moments/,
      ],
      [
        { intent: "add", ...calculation, sourceId: [bob, "no-such-moment"] },
        /only from this Scenario's Moments/,
      ],
      [
        { intent: "update", momentId: bob, ...calculation, sourceId: bob },
        /can't be calculated from itself/,
      ],
      [
        { intent: "update", momentId: alice, ...calculation, sourceId: bob },
        /compared by a Compared Moment/,
      ],
      [{ intent: "add", ...calculation }, /at least one Moment/],
      [{ intent: "add", ...offset, sourceId: [bob, alice] }, /from one Moment/],
      [{ intent: "add", ...offset, offsetYears: "-1", sourceId: bob }, /0 to/],
    ];
    for (const [form, message] of refusals) {
      const response = await post(form);
      expect(response.status(), JSON.stringify(form)).toBe(400);
      expect(await response.text()).toMatch(message);
    }
  });
});

test.describe("Offset Moments", () => {
  let email: string;

  test.beforeEach(async ({ context }) => {
    email = testEmail();
    await loginAsNewUser(context, email);
  });

  test.afterEach(async () => {
    await deleteUserByEmail(email);
  });

  test("a Stream anchored to an Offset Moment moves when the Offset Moment's input moves", async ({
    page,
  }) => {
    const { scenario, stream } = await createScenarioWithMoment(email);
    await page.goto(`/scenarios/${scenario.id}`);
    await page.waitForLoadState("networkidle");

    const add = page
      .getByRole("region", { name: "Moments" })
      .getByRole("form", { name: "Add a Moment" });
    await add.getByLabel("Name").fill("Pension starts");
    await add.getByLabel("Rule").selectOption("offset");
    await add.getByLabel("Number of Years").fill("1");
    await add.getByLabel("Before or after").selectOption("after");
    await add.getByLabel("Counted from").selectOption({ label: "Bob retires" });
    await add.getByRole("button", { name: "Add Moment" }).click();

    const row = momentRow(page, "Pension starts");
    await expect(row.getByRole("status", { name: "Year" })).toHaveText("2028");
    await expect(row).toContainText("1 Year after Bob retires");

    await page.goto(`/scenarios/${scenario.id}/streams/${stream.id}`);
    await page.waitForLoadState("networkidle");
    const editor = page.getByRole("region", { name: "Stream editor" });
    await editor
      .getByLabel("Start Moment")
      .selectOption({ label: "Pension starts (calculated: 2028)" });
    await editor.getByRole("button", { name: "Save" }).click();
    await expect(editor.getByRole("status")).toContainText("Saved");
    await expect.poll(() => firstYearOnChart(page, stream.id)).toBe(2028);

    const bob = momentRow(page, "Bob retires");
    await bob.getByLabel("Year").fill("2025");
    await bob.getByLabel("Year").press("Enter");

    await expect(row.getByRole("status", { name: "Year" })).toHaveText("2026");
    await expect.poll(() => firstYearOnChart(page, stream.id)).toBe(2026);
  });

  test("deleting an Offset Moment deletes the Moment created for a Stream it was the last use of, and says so", async ({
    page,
  }) => {
    const { scenario, stream } = await createScenarioWithMoment(email);
    // "Pension stops" was created for the Pension; once the Pension runs for
    // a Length instead, only the Offset Moment "Pension review" uses it.
    const pensionStops = await prisma.moment.findFirstOrThrow({
      where: { scenarioId: scenario.id, name: "Pension stops" },
    });
    await prisma.moment.create({
      data: {
        scenarioId: scenario.id,
        name: "Pension review",
        color: "SKY_BLUE",
        rule: "offset",
        offsetYears: -1,
        sources: { create: [{ sourceMomentId: pensionStops.id }] },
      },
    });
    await prisma.stream.update({
      where: { id: stream.id },
      data: { stopKind: "length", stopMomentId: null, stopLength: 3 },
    });
    await page.goto(`/scenarios/${scenario.id}`);
    await page.waitForLoadState("networkidle");

    await expect(momentRow(page, "Pension review")).toContainText(
      "1 Year before Pension stops",
    );
    await momentRow(page, "Pension review")
      .getByRole("button", { name: "Delete" })
      .click();

    const deleted = page
      .getByRole("region", { name: "Moments" })
      .getByRole("status")
      .filter({ hasText: "Deleted" });
    await expect(deleted).toContainText('"Pension stops"');
    await expect(deleted).toContainText('"Pension review"');
    await expect(momentRow(page, "Pension stops")).toHaveCount(0);
    await expect(momentRow(page, "Bob retires")).toBeVisible();
  });
});

import type { Browser, Page } from "@playwright/test";
import { expect, test } from "@playwright/test";

import { prisma } from "~/db.server";
import type { User } from "~/models/user.server";

import {
  createScenarioWithCalculatedMoment,
  deleteUserByEmail,
  logInAs,
  loginAsNewUser,
  testEmail,
} from "./helpers";

// The Chart's timeline starts in 2024, so 2024 is grid column 1.
const FIRST_YEAR = 2024;

/** The first Year the Chart draws the Stream with this name from. */
async function firstYearOnChart(page: Page, streamName: string) {
  const span = page
    .getByRole("listitem")
    .filter({ has: page.getByRole("link", { name: streamName }) })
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

function momentYear(page: Page, name: string) {
  return momentRow(page, name).getByRole("status", { name: "Year" });
}

async function branch(page: Page, name: string) {
  const form = page.getByRole("form", { name: "Branch this Scenario" });
  await form.getByLabel("Branch name").fill(name);
  await form.getByRole("button", { name: "Branch" }).click();
}

/** The Scenario as its owner sees it: unchanged by anything done to a Branch. */
async function expectOriginalUnchanged(page: Page, scenarioId: string) {
  await page.goto(`/scenarios/${scenarioId}`);
  await expect(page.getByRole("heading", { name: "Later life" })).toBeVisible();
  await expect(momentRow(page, "Bob dies").getByLabel("Year")).toHaveValue(
    "2026",
  );
  await expect(momentYear(page, "First Person dies")).toHaveText("2026");
  await expect.poll(() => firstYearOnChart(page, "Care")).toBe(2026);
  await expect(page.getByRole("list", { name: "Alice's age" })).toBeVisible();
}

test.describe("Branching a Scenario", () => {
  let emails: string[] = [];
  let owner: User;
  let scenarioId: string;

  test.beforeEach(async ({ browser }) => {
    const ownerEmail = testEmail();
    emails = [ownerEmail];
    const context = await browser.newContext();
    owner = await loginAsNewUser(context, ownerEmail);
    await context.close();
    const { scenario } = await createScenarioWithCalculatedMoment(ownerEmail);
    scenarioId = scenario.id;
    await prisma.person.create({
      data: { scenarioId, name: "Alice", birthYear: 1960 },
    });
  });

  test.afterEach(async () => {
    await Promise.all(emails.map((email) => deleteUserByEmail(email)));
  });

  async function ownerPage(browser: Browser) {
    const context = await browser.newContext();
    await logInAs(context, owner);
    return context.newPage();
  }

  async function anotherUsersPage(browser: Browser) {
    const context = await browser.newContext();
    const email = testEmail();
    emails.push(email);
    await loginAsNewUser(context, email);
    return context.newPage();
  }

  test("the owner can Branch a Scenario, and editing the Branch leaves the original unchanged", async ({
    browser,
  }) => {
    const page = await ownerPage(browser);
    await page.goto(`/scenarios/${scenarioId}`);
    await branch(page, "Later life, Bob retires late");

    await expect(
      page.getByRole("heading", { name: "Later life, Bob retires late" }),
    ).toBeVisible();
    expect(page.url()).not.toContain(scenarioId);
    // Taken now: a Moment saved before the page is interactive posts the
    // whole page to the Moments route, leaving the URL there.
    const branchUrl = page.url();
    await expect(page.getByText("Private")).toBeVisible();
    await expect(page.getByRole("list", { name: "Alice's age" })).toBeVisible();
    await expect(momentYear(page, "First Person dies")).toHaveText("2026");
    await expect(momentRow(page, "First Person dies")).toContainText(
      "earliest of Bob dies, Alice dies",
    );
    await expect.poll(() => firstYearOnChart(page, "Care")).toBe(2026);

    // Moving the Branch's own source Moment moves its Calculated Moment and
    // the Stream anchored to it, so both refer to the Branch's Moments.
    const bob = momentRow(page, "Bob dies");
    await bob.getByLabel("Year").fill("2029");
    await bob.getByLabel("Year").press("Enter");
    await expect(momentYear(page, "First Person dies")).toHaveText("2028");
    await expect.poll(() => firstYearOnChart(page, "Care")).toBe(2028);

    await page.goto(`${branchUrl}/household`);
    await page.getByLabel("Starting Balance").fill("5000");
    // Navigating away while the save is in flight would cancel it, so wait
    // for it to finish.
    const saved = page.waitForResponse(
      (response) =>
        response.request().method() === "POST" &&
        new URL(response.url()).pathname.includes("/household"),
    );
    await page.getByRole("button", { name: "Save Scenario" }).click();
    expect((await saved).ok()).toBe(true);
    await page.goto(`${branchUrl}/household`);
    await expect(page.getByLabel("Starting Balance")).toHaveValue("5000");

    await page.goto("/scenarios");
    await expect(
      page.getByRole("link", { name: "Later life, Bob retires late" }),
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Later life", exact: true }),
    ).toBeVisible();

    await expectOriginalUnchanged(page, scenarioId);
    await page.goto(`/scenarios/${scenarioId}/household`);
    await expect(page.getByLabel("Starting Balance")).toHaveValue("0");
  });

  test("another user can Branch a shared Scenario into their own Scenarios", async ({
    browser,
  }) => {
    await prisma.scenario.update({
      where: { id: scenarioId },
      data: { shared: true },
    });
    const page = await anotherUsersPage(browser);
    await page.goto(`/scenarios/${scenarioId}`);
    await expect(page.getByRole("region", { name: "Sharing" })).toHaveCount(0);

    await branch(page, "My later life");

    await expect(
      page.getByRole("heading", { name: "My later life" }),
    ).toBeVisible();
    // The Branch is theirs: private, and editable by them.
    await expect(page.getByText("Private")).toBeVisible();
    await expect(page.getByRole("list", { name: "Alice's age" })).toBeVisible();
    const bob = momentRow(page, "Bob dies");
    await bob.getByLabel("Year").fill("2029");
    await bob.getByLabel("Year").press("Enter");
    await expect(momentYear(page, "First Person dies")).toHaveText("2028");

    await page.goto("/scenarios");
    await expect(
      page.getByRole("link", { name: "My later life" }),
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Later life", exact: true }),
    ).toHaveCount(0);

    await expectOriginalUnchanged(await ownerPage(browser), scenarioId);
  });

  test("a Branch needs a name", async ({ browser }) => {
    const page = await ownerPage(browser);
    await page.goto(`/scenarios/${scenarioId}`);
    await branch(page, "  ");
    await expect(page.getByText("Name is required")).toBeVisible();
  });

  test("a logged-out visitor of a shared Scenario cannot Branch it", async ({
    browser,
    baseURL,
  }) => {
    await prisma.scenario.update({
      where: { id: scenarioId },
      data: { shared: true },
    });
    const page = await (await browser.newContext()).newPage();
    await page.goto(`/scenarios/${scenarioId}`);
    await expect(
      page.getByRole("heading", { name: "Later life" }),
    ).toBeVisible();
    await expect(
      page.getByRole("form", { name: "Branch this Scenario" }),
    ).toHaveCount(0);

    const response = await page.request.post(
      `/scenarios/${scenarioId}/branch`,
      {
        form: { name: "Sneaky" },
        headers: { Origin: baseURL ?? "" },
        maxRedirects: 0,
      },
    );
    expect(response.status()).toBe(302);
    expect(response.headers().location).toContain("/login");
  });

  test("another user cannot Branch a private Scenario: it is not found", async ({
    browser,
    baseURL,
  }) => {
    const page = await anotherUsersPage(browser);
    const response = await page.request.post(
      `/scenarios/${scenarioId}/branch`,
      {
        form: { name: "Sneaky" },
        headers: { Origin: baseURL ?? "" },
        maxRedirects: 0,
      },
    );
    expect(response.status()).toBe(404);
    await page.goto("/scenarios");
    await expect(page.getByText("No Scenarios yet")).toBeVisible();
  });
});

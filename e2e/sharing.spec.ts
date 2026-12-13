import { faker } from "@faker-js/faker";
import type { Browser, Page } from "@playwright/test";
import { expect, test } from "@playwright/test";

import type { User } from "~/models/user.server";

import {
  createDemoScenario,
  deleteUserByEmail,
  logInAs,
  loginAsNewUser,
} from "./helpers";

function testEmail() {
  return `${faker.internet.username()}-${Date.now()}@example.com`;
}

type Visitor = "another user" | "a logged-out visitor";
const VISITORS: Visitor[] = ["another user", "a logged-out visitor"];

test.describe("sharing a Scenario", () => {
  let emails: string[] = [];
  let owner: User;
  let scenarioId: string;
  let streamId: string;

  test.beforeEach(async ({ browser }) => {
    const ownerEmail = testEmail();
    emails = [ownerEmail];
    const context = await browser.newContext();
    owner = await loginAsNewUser(context, ownerEmail);
    await context.close();
    const scenario = await createDemoScenario(ownerEmail, "Retire Early");
    scenarioId = scenario.id;
    streamId = scenario.streams[0].id;
  });

  test.afterEach(async () => {
    await Promise.all(emails.map((email) => deleteUserByEmail(email)));
  });

  async function ownerPage(browser: Browser) {
    const context = await browser.newContext();
    await logInAs(context, owner);
    return context.newPage();
  }

  async function visitorPage(browser: Browser, visitor: Visitor) {
    const context = await browser.newContext();
    if (visitor === "another user") {
      const email = testEmail();
      emails.push(email);
      await loginAsNewUser(context, email);
    }
    return context.newPage();
  }

  async function setSharing(page: Page, shared: boolean) {
    await page.goto(`/scenarios/${scenarioId}`);
    await page
      .getByRole("button", {
        name: shared ? "Turn sharing on" : "Turn sharing off",
      })
      .click();
    await expect(
      page.getByText(shared ? "Shared: anyone with the link" : "Private"),
    ).toBeVisible();
  }

  test("a Scenario starts private, and its owner can share it and copy its link", async ({
    browser,
    baseURL,
  }) => {
    const page = await ownerPage(browser);
    await page.goto(`/scenarios/${scenarioId}`);
    await expect(page.getByText("Private")).toBeVisible();
    await expect(page.getByLabel("Link to share")).toHaveCount(0);

    await setSharing(page, true);

    await expect(page.getByLabel("Link to share")).toHaveValue(
      `${baseURL}/scenarios/${scenarioId}`,
    );
    await expect(page.getByRole("button", { name: "Copy link" })).toBeVisible();
  });

  for (const visitor of VISITORS) {
    test(`${visitor} can view a shared Scenario but sees no editing controls`, async ({
      browser,
    }) => {
      await setSharing(await ownerPage(browser), true);
      const page = await visitorPage(browser, visitor);

      const chart = await page.goto(`/scenarios/${scenarioId}`);
      expect(chart?.status()).toBe(200);
      await expect(
        page.getByRole("heading", { name: "Retire Early" }),
      ).toBeVisible();
      await expect(
        page.getByRole("heading", { name: "Balance" }),
      ).toBeVisible();
      await expect(page.getByRole("region", { name: "Sharing" })).toHaveCount(
        0,
      );

      await page.getByRole("link", { name: "Salary" }).click();
      await expect(page.getByRole("heading", { name: "Salary" })).toBeVisible();
      await expect(page.getByText("$50,000")).toBeVisible();
      // A logged-in visitor's only text box is the name for a Branch.
      const branchNames = visitor === "another user" ? 1 : 0;
      await expect(page.getByRole("textbox")).toHaveCount(branchNames);
      await expect(page.getByLabel("Branch name")).toHaveCount(branchNames);
      await expect(page.getByRole("combobox")).toHaveCount(0);
      await expect(page.getByRole("button", { name: "Save" })).toHaveCount(0);
    });
  }

  for (const visitor of VISITORS) {
    test(`${visitor} sees a shared Scenario's Household read-only`, async ({
      browser,
    }) => {
      await setSharing(await ownerPage(browser), true);
      const page = await visitorPage(browser, visitor);

      await page.goto(`/scenarios/${scenarioId}`);
      await expect(
        page.getByRole("heading", { name: "Retire Early" }),
      ).toBeVisible();
      await expect(
        page.getByRole("link", { name: "Edit Household" }),
      ).toHaveCount(0);

      await page.goto(`/scenarios/${scenarioId}/household`);
      const household = page.locator("#household");
      await expect(household).toContainText("Timeline: 2024 to 2030");
      await expect(household).toContainText("Starting Balance: $1,000");
      await expect(household.getByRole("textbox")).toHaveCount(0);
      await expect(household.getByRole("button")).toHaveCount(0);
    });
  }

  for (const visitor of VISITORS) {
    test(`${visitor} cannot change a shared Scenario or its sharing: the change is refused as not found`, async ({
      browser,
      baseURL,
    }) => {
      const owners = await ownerPage(browser);
      await setSharing(owners, true);
      const page = await visitorPage(browser, visitor);
      const headers = { Origin: baseURL ?? "" };

      const streamChange = await page.request.post(
        `/scenarios/${scenarioId}/streams/${streamId}`,
        {
          form: {
            intent: "save",
            name: "Hijacked",
            color: "RED",
            direction: "expense",
            amount: "1",
            amountPer: "year",
            startKind: "year",
            startYear: "2024",
            stopKind: "year",
            stopYear: "2030",
          },
          headers,
        },
      );
      expect(streamChange.status()).toBe(404);

      const sharingChange = await page.request.post(
        `/scenarios/${scenarioId}/sharing`,
        { form: { shared: "off" }, headers, maxRedirects: 0 },
      );
      expect(sharingChange.status()).toBe(404);

      await owners.goto(`/scenarios/${scenarioId}/streams/${streamId}`);
      await expect(
        owners
          .getByRole("region", { name: "Stream editor" })
          .getByLabel("Name"),
      ).toHaveValue("Salary");
      await expect(
        owners
          .getByRole("region", { name: "Stream editor" })
          .getByLabel("Amount", { exact: true }),
      ).toHaveValue("50000");
      await owners.goto(`/scenarios/${scenarioId}`);
      await expect(
        owners.getByText("Shared: anyone with the link"),
      ).toBeVisible();
    });

    test(`after sharing is turned off, ${visitor} finds the Scenario not found again`, async ({
      browser,
    }) => {
      const owners = await ownerPage(browser);
      await setSharing(owners, true);
      const page = await visitorPage(browser, visitor);
      expect((await page.goto(`/scenarios/${scenarioId}`))?.status()).toBe(200);

      await setSharing(owners, false);

      expect((await page.goto(`/scenarios/${scenarioId}`))?.status()).toBe(404);
      expect(
        (
          await page.goto(`/scenarios/${scenarioId}/streams/${streamId}`)
        )?.status(),
      ).toBe(404);
    });
  }

  test("there is no separate view-only page for a Stream", async ({
    browser,
  }) => {
    const page = await ownerPage(browser);
    for (const path of [
      `/scenarios/${scenarioId}/streams/${streamId}/viewOnly`,
      `/scenarios/${scenarioId}/viewOnly`,
      `/viewOnly`,
    ]) {
      expect((await page.goto(path))?.status()).toBe(404);
    }
  });
});

import type { Browser } from "@playwright/test";
import { expect, test } from "@playwright/test";

import type { User } from "~/models/user.server";

import {
  createDemoScenario,
  deleteUserByEmail,
  logInAs,
  loginAsNewUser,
  testEmail,
} from "./helpers";

const MISSING_SCENARIO_ID = "no-such-scenario";

type Visitor = "another user" | "a logged-out visitor";
const VISITORS: Visitor[] = ["another user", "a logged-out visitor"];

test.describe("a private Scenario is only open to its owner", () => {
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

  test("the owner can view and edit their Scenario", async ({ browser }) => {
    const page = await ownerPage(browser);

    const response = await page.goto(`/scenarios/${scenarioId}`);
    expect(response?.status()).toBe(200);
    await expect(page.getByRole("heading", { name: "Balance" })).toBeVisible();

    await page.goto(`/scenarios/${scenarioId}/streams/${streamId}`);
    const editor = page.getByRole("region", { name: "Stream editor" });
    await editor.getByLabel("Name").fill("Pension");
    await editor.getByRole("button", { name: "Save" }).click();
    await expect(page.getByRole("link", { name: "Pension" })).toBeVisible();
  });

  for (const visitor of VISITORS) {
    test(`${visitor} finds a private Scenario not found, the same as a missing one`, async ({
      browser,
    }) => {
      const page = await visitorPage(browser, visitor);

      const missing = await page.goto(`/scenarios/${MISSING_SCENARIO_ID}`);
      expect(missing?.status()).toBe(404);
      const notFoundText = await page.locator("body").innerText();

      const scenario = await page.goto(`/scenarios/${scenarioId}`);
      expect(scenario?.status()).toBe(404);
      expect(await page.locator("body").innerText()).toBe(notFoundText);

      const stream = await page.goto(
        `/scenarios/${scenarioId}/streams/${streamId}`,
      );
      expect(stream?.status()).toBe(404);
      expect(await page.locator("body").innerText()).toBe(notFoundText);
    });

    test(`${visitor} cannot change a private Scenario: the change is refused as not found`, async ({
      browser,
      baseURL,
    }) => {
      const page = await visitorPage(browser, visitor);

      const response = await page.request.post(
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
          headers: { Origin: baseURL ?? "" },
        },
      );
      expect(response.status()).toBe(404);

      const ownersView = await ownerPage(browser);
      await ownersView.goto(`/scenarios/${scenarioId}/streams/${streamId}`);
      await expect(
        ownersView
          .getByRole("region", { name: "Stream editor" })
          .getByLabel("Name"),
      ).toHaveValue("Salary");
    });

    test(`${visitor} cannot change a private Scenario's Household: the change is refused as not found`, async ({
      browser,
      baseURL,
    }) => {
      const page = await visitorPage(browser, visitor);

      const response = await page.request.post(
        `/scenarios/${scenarioId}/household`,
        {
          form: {
            intent: "details",
            name: "Hijacked",
            firstYear: "2024",
            lastYear: "2030",
            startingBalance: "0",
          },
          headers: { Origin: baseURL ?? "" },
        },
      );
      expect(response.status()).toBe(404);

      const ownersView = await ownerPage(browser);
      await ownersView.goto(`/scenarios/${scenarioId}/household`);
      await expect(ownersView.getByLabel("Scenario name")).toHaveValue(
        "Retire Early",
      );
    });

    test(`${visitor} gets not found for an invalid change too, never what's wrong with it`, async ({
      browser,
      baseURL,
    }) => {
      const page = await visitorPage(browser, visitor);
      const invalidChanges: [string, Record<string, string>][] = [
        ["household", { intent: "details", name: "", firstYear: "x" }],
        ["household", { intent: "addPerson", personName: "" }],
        ["moments", { intent: "add", name: "", year: "x" }],
        ["streams/new", { name: "", amount: "x" }],
        [`streams/${streamId}`, { intent: "save", name: "", amount: "x" }],
        ["sharing", { shared: "maybe" }],
      ];
      for (const [path, form] of invalidChanges) {
        const response = await page.request.post(
          `/scenarios/${scenarioId}/${path}`,
          { form, headers: { Origin: baseURL ?? "" } },
        );
        expect(response.status(), `${path} ${form.intent ?? ""}`).toBe(404);
      }
    });
  }

  test("another user gets not found for a Branch of a private Scenario, even without a name", async ({
    browser,
    baseURL,
  }) => {
    const page = await visitorPage(browser, "another user");
    const response = await page.request.post(
      `/scenarios/${scenarioId}/branch`,
      { form: { name: "" }, headers: { Origin: baseURL ?? "" } },
    );
    expect(response.status()).toBe(404);
  });
});

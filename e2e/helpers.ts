import { faker } from "@faker-js/faker";
import type { BrowserContext } from "@playwright/test";
import { parse } from "cookie";

import { prisma } from "~/db.server";
import type { User } from "~/models/user.server";
import { createUser } from "~/models/user.server";
import { createUserSession } from "~/session.server";

export { deleteUserByEmail } from "~/models/user.server";

/**
 * Creates a minimal Scenario with one Income Stream for a user, directly in
 * the database. Deleted automatically when the user is deleted (cascade).
 */
export async function createDemoScenario(userEmail: string, name: string) {
  const user = await prisma.user.findUniqueOrThrow({
    where: { email: userEmail },
  });
  return prisma.scenario.create({
    include: { streams: true },
    data: {
      name,
      firstYear: 2024,
      lastYear: 2030,
      startingBalance: 1000,
      ownerId: user.id,
      streams: {
        create: [
          {
            name: "Salary",
            amountPerYear: 50000,
            direction: "income",
            color: "SKY_BLUE",
            startKind: "year",
            startYear: 2024,
            stopKind: "year",
            stopYear: 2030,
          },
        ],
      },
    },
  });
}

/**
 * Creates a user directly in the database and installs their session cookie
 * into the browser context, skipping the login UI.
 */
export async function loginAsNewUser(context: BrowserContext, email: string) {
  if (!email.endsWith("@example.com")) {
    throw new Error("All test emails must end in @example.com");
  }

  const user = await createUser(email, "myreallystrongpassword");
  await logInAs(context, user);
  return user;
}

/** Installs a session cookie for an existing user into the browser context. */
export async function logInAs(context: BrowserContext, user: User) {
  const response = await createUserSession({
    request: new Request("test://test"),
    userId: user.id,
    remember: false,
    redirectTo: "/",
  });

  const setCookie = response.headers.get("Set-Cookie");
  if (!setCookie) {
    throw new Error("Cookie missing from createUserSession response");
  }
  const sessionValue = parse(setCookie).__session;
  if (!sessionValue) {
    throw new Error("__session cookie missing");
  }

  await context.addCookies([
    {
      name: "__session",
      value: sessionValue,
      domain: "127.0.0.1",
      path: "/",
    },
  ]);
}

/**
 * Creates a Scenario (2024–2030) with the Moment "Bob retires" in 2027 and
 * an Income Stream "Pension" that starts at that Moment and stops in 2030.
 */
export async function createScenarioWithMoment(userEmail: string) {
  const user = await prisma.user.findUniqueOrThrow({
    where: { email: userEmail },
  });
  const scenario = await prisma.scenario.create({
    data: {
      name: "Retirement",
      firstYear: 2024,
      lastYear: 2030,
      startingBalance: 0,
      ownerId: user.id,
      moments: {
        create: [{ name: "Bob retires", color: "PURPLE", year: 2027 }],
      },
    },
    include: { moments: true },
  });
  const moment = scenario.moments[0];
  const stream = await prisma.stream.create({
    data: {
      scenarioId: scenario.id,
      name: "Pension",
      amountPerYear: 10000,
      direction: "income",
      color: "GREEN",
      startKind: "moment",
      startMomentId: moment.id,
      stopKind: "year",
      stopYear: 2030,
    },
  });
  return { scenario, moment, stream };
}

/**
 * Creates a Scenario (2024–2030) with the Moments "Alice dies" (2028) and
 * "Bob dies" (2026), the Calculated Moment "First Person dies" (the earliest
 * of the Moments given by `sourceNames`, both by default), and an Expense
 * Stream "Care" that starts at "First Person dies" and stops in 2030.
 */
export async function createScenarioWithCalculatedMoment(
  userEmail: string,
  sourceNames: string[] = ["Alice dies", "Bob dies"],
) {
  const user = await prisma.user.findUniqueOrThrow({
    where: { email: userEmail },
  });
  const scenario = await prisma.scenario.create({
    data: {
      name: "Later life",
      firstYear: 2024,
      lastYear: 2030,
      startingBalance: 0,
      ownerId: user.id,
      moments: {
        create: [
          { name: "Alice dies", color: "RED", year: 2028 },
          { name: "Bob dies", color: "PURPLE", year: 2026 },
        ],
      },
    },
    include: { moments: true },
  });
  const sources = scenario.moments.filter((m) => sourceNames.includes(m.name));
  const calculated = await prisma.moment.create({
    data: {
      scenarioId: scenario.id,
      name: "First Person dies",
      color: "ORANGE",
      rule: "earliest",
      sources: {
        create: sources.map((source) => ({ sourceMomentId: source.id })),
      },
    },
  });
  const stream = await prisma.stream.create({
    data: {
      scenarioId: scenario.id,
      name: "Care",
      amountPerYear: 20000,
      direction: "expense",
      color: "YELLOW",
      startKind: "moment",
      startMomentId: calculated.id,
      stopKind: "year",
      stopYear: 2030,
    },
  });
  return { scenario, calculated, stream };
}

/** A fresh, unique email for a test user. */
export function testEmail() {
  return `${faker.internet.username()}-${Date.now()}@example.com`;
}

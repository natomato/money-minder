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

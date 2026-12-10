import type { BrowserContext } from "@playwright/test";
import { parse } from "cookie";

import { prisma } from "~/db.server";
import { createUser } from "~/models/user.server";
import { createUserSession } from "~/session.server";

export { deleteUserByEmail } from "~/models/user.server";

/**
 * Creates a minimal chart with one income stream for a user, directly in
 * the database. Deleted automatically when the user is deleted (cascade).
 */
export async function createDemoChart(userEmail: string, name: string) {
  const user = await prisma.user.findUniqueOrThrow({
    where: { email: userEmail },
  });
  return prisma.chart.create({
    data: {
      name,
      startDate: "2024-01-01T00:00:00-00:00",
      stopDate: "2030-01-01T00:00:00-00:00",
      savings: 1000,
      creatorId: user.id,
      streams: {
        create: [
          {
            name: "Salary",
            amountPerYr: 50000,
            isIncome: true,
            color: "SKY_BLUE",
            streamBoundary: "Date_to_Date",
            startDate: "2024-01-01T00:00:00-00:00",
            stopDate: "2030-01-01T00:00:00-00:00",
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

  return user;
}

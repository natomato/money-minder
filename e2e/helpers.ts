import type { BrowserContext } from "@playwright/test";
import { parse } from "cookie";

import { createUser } from "~/models/user.server";
import { createUserSession } from "~/session.server";

export { deleteUserByEmail } from "~/models/user.server";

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

import { useMemo } from "react";
import { useMatches } from "react-router";

import type { User } from "~/models/user.server";

const DEFAULT_REDIRECT = "/";

/**
 * This should be used any time the redirect path is user-provided
 * (Like the query string on our login/signup pages). This avoids
 * open-redirect vulnerabilities.
 * @param {string} to The redirect destination
 * @param {string} defaultRedirect The redirect to use if the to is unsafe.
 */
export function safeRedirect(
  to: FormDataEntryValue | string | null | undefined,
  defaultRedirect: string = DEFAULT_REDIRECT,
) {
  if (!to || typeof to !== "string") {
    return defaultRedirect;
  }

  if (!to.startsWith("/") || to.startsWith("//")) {
    return defaultRedirect;
  }

  return to;
}

/**
 * This base hook is used in other hooks to quickly search for specific data
 * across all loader data using useMatches.
 * @param {string} id The route id
 * @returns {JSON|undefined} The router data or undefined if not found
 */
export function useMatchesData(
  id: string,
): Record<string, unknown> | undefined {
  const matchingRoutes = useMatches();
  const route = useMemo(
    () => matchingRoutes.find((route) => route.id === id),
    [matchingRoutes, id],
  );
  return route?.loaderData as Record<string, unknown>;
}

function isUser(user: unknown): user is User {
  return (
    user != null &&
    typeof user === "object" &&
    "email" in user &&
    typeof user.email === "string"
  );
}

export function useOptionalUser(): User | undefined {
  const data = useMatchesData("root");
  if (!data || !isUser(data.user)) {
    return undefined;
  }
  return data.user;
}

export function useUser(): User {
  const maybeUser = useOptionalUser();
  if (!maybeUser) {
    throw new Error(
      "No user found in root loader, but user is required by useUser. If user is optional, try useOptionalUser instead.",
    );
  }
  return maybeUser;
}

export function validateEmail(email: unknown): email is string {
  return typeof email === "string" && email.length > 3 && email.includes("@");
}

function shortNumbers(num: number): string {
  // Validate input
  if (num < -90000000 || num > 90000000) {
    throw new Error("Number must be between -90 million and 90 million");
  }

  // Handle zero separately to avoid -0
  if (num === 0) return "0";

  // Store sign and work with absolute value
  const isNegative = num < 0;
  const absNum = Math.abs(num);

  let result: string;

  // For millions
  if (absNum >= 1000000) {
    const millions = (absNum / 1000000).toFixed();
    result = `${parseFloat(millions)}m`;
  }
  // For thousands
  else if (absNum >= 1000) {
    const thousands = (absNum / 1000).toFixed();
    result = `${parseFloat(thousands)}k`;
  }
  // For numbers less than 1000
  else {
    result = absNum.toString();
  }

  return isNegative ? `-${result}` : result;
}

export function shorten(word: string | number, len = 6): string {
  if (typeof word === "number") {
    return shortNumbers(word);
  }
  if (word.length <= len) return word;
  return word.substring(word.length - len);
}

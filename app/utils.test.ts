import { shorten, validateEmail } from "./utils";

test("validateEmail returns false for non-emails", () => {
  expect(validateEmail(undefined)).toBe(false);
  expect(validateEmail(null)).toBe(false);
  expect(validateEmail("")).toBe(false);
  expect(validateEmail("not-an-email")).toBe(false);
  expect(validateEmail("n@")).toBe(false);
});

test("validateEmail returns true for emails", () => {
  expect(validateEmail("kody@example.com")).toBe(true);
});

test("a Balance of any size is written short, in thousands or millions", () => {
  expect(shorten(2000)).toBe("2k");
  expect(shorten(-150_000_000)).toBe("-150m");
  expect(shorten(4_000_000_000)).toBe("4000m");
});

// Reading a Scenario's details and its Household's People from form input.
// Pure: turns submitted text into domain values, or into a message per field.
// Vocabulary follows GLOSSARY.md.
import {
  EARLIEST_YEAR,
  LATEST_YEAR,
  parseWholeNumber,
  parseYear,
} from "~/scenario/form-numbers";

export interface ScenarioDetails {
  name: string;
  firstYear: number;
  lastYear: number;
  startingBalance: number;
}

export interface PersonDetails {
  name: string;
  birthYear: number;
}

/** Form input: whatever was submitted for each field, if anything. */
export type Submitted<T> = Partial<Record<keyof T, unknown>>;

export type FieldErrors<T> = Partial<Record<keyof T, string>>;

export type Parsed<T> =
  { ok: true; value: T } | { ok: false; errors: FieldErrors<T> };

export function parseScenarioDetails(
  submitted: Submitted<ScenarioDetails>,
): Parsed<ScenarioDetails> {
  const errors: FieldErrors<ScenarioDetails> = {};
  const name = parseName(submitted.name);
  if (name === null) errors.name = "Name is required";
  const firstYear = parseYear(submitted.firstYear);
  if (firstYear === undefined) errors.firstYear = yearMessage("First Year");
  const lastYear = parseYear(submitted.lastYear);
  if (lastYear === undefined) errors.lastYear = yearMessage("Last Year");
  else if (firstYear !== undefined && lastYear < firstYear) {
    errors.lastYear = "Last Year can't be before First Year";
  }
  const startingBalance = parseWholeNumber(submitted.startingBalance);
  if (startingBalance === undefined) {
    errors.startingBalance =
      "Starting Balance must be a whole number of dollars";
  }
  if (
    name === null ||
    firstYear === undefined ||
    lastYear === undefined ||
    startingBalance === undefined ||
    Object.keys(errors).length > 0
  ) {
    return { ok: false, errors };
  }
  return { ok: true, value: { name, firstYear, lastYear, startingBalance } };
}

export function parsePerson(
  submitted: Submitted<PersonDetails>,
): Parsed<PersonDetails> {
  const errors: FieldErrors<PersonDetails> = {};
  const name = parseName(submitted.name);
  if (name === null) errors.name = "Name is required";
  const birthYear = parseYear(submitted.birthYear);
  if (birthYear === undefined) errors.birthYear = yearMessage("Birth year");
  if (name === null || birthYear === undefined) return { ok: false, errors };
  return { ok: true, value: { name, birthYear } };
}

function parseName(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const name = value.trim();
  return name === "" ? null : name;
}

function yearMessage(field: string) {
  return `${field} must be a Year between ${EARLIEST_YEAR} and ${LATEST_YEAR}`;
}

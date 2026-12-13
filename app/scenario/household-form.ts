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
  startingBalance: number;
}

export interface PersonDetails {
  name: string;
  birthYear: number;
}

/** A Person being added: also the Year of their death Moment. */
export interface NewPersonDetails extends PersonDetails {
  deathYear: number;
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
  const startingBalance = parseWholeNumber(submitted.startingBalance);
  if (startingBalance === undefined) {
    errors.startingBalance =
      "Starting Balance must be a whole number of dollars";
  }
  if (name === null || startingBalance === undefined) {
    return { ok: false, errors };
  }
  return { ok: true, value: { name, startingBalance } };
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

/** A Person being added, with the Year of their death Moment. */
export function parseNewPerson(
  submitted: Submitted<NewPersonDetails>,
): Parsed<NewPersonDetails> {
  const person = parsePerson(submitted);
  const errors: FieldErrors<NewPersonDetails> = person.ok
    ? {}
    : { ...person.errors };
  const deathYear = parseYear(submitted.deathYear);
  if (deathYear === undefined) errors.deathYear = yearMessage("Death Year");
  else if (person.ok && deathYear < person.value.birthYear) {
    errors.deathYear = "Death Year can't be before the birth year";
  }
  if (!person.ok || deathYear === undefined || errors.deathYear) {
    return { ok: false, errors };
  }
  return { ok: true, value: { ...person.value, deathYear } };
}

function parseName(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const name = value.trim();
  return name === "" ? null : name;
}

function yearMessage(field: string) {
  return `${field} must be a Year between ${EARLIEST_YEAR} and ${LATEST_YEAR}`;
}

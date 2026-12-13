// Reading a Scenario's details and its Household's People from form input.
// Pure: turns submitted text into domain values, or into a message per field.
// Vocabulary follows GLOSSARY.md.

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

// Bounds keep a timeline to a size the Chart can draw.
const EARLIEST_YEAR = 1900;
const LATEST_YEAR = 2200;

export function parseScenarioDetails(
  submitted: Submitted<ScenarioDetails>,
): Parsed<ScenarioDetails> {
  const errors: FieldErrors<ScenarioDetails> = {};
  const name = parseName(submitted.name);
  if (name === null) errors.name = "Name is required";
  const firstYear = parseYear(submitted.firstYear);
  if (firstYear === null) errors.firstYear = yearMessage("First Year");
  const lastYear = parseYear(submitted.lastYear);
  if (lastYear === null) errors.lastYear = yearMessage("Last Year");
  else if (firstYear !== null && lastYear < firstYear) {
    errors.lastYear = "Last Year can't be before First Year";
  }
  const startingBalance = parseWholeNumber(submitted.startingBalance);
  if (startingBalance === null) {
    errors.startingBalance =
      "Starting Balance must be a whole number of dollars";
  }
  if (
    name === null ||
    firstYear === null ||
    lastYear === null ||
    startingBalance === null ||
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
  if (birthYear === null) errors.birthYear = yearMessage("Birth year");
  if (name === null || birthYear === null) return { ok: false, errors };
  return { ok: true, value: { name, birthYear } };
}

function parseName(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const name = value.trim();
  return name === "" ? null : name;
}

function parseWholeNumber(value: unknown): number | null {
  if (typeof value !== "string" || !/^-?\d{1,15}$/.test(value.trim())) {
    return null;
  }
  return Number(value.trim());
}

function parseYear(value: unknown): number | null {
  const year = parseWholeNumber(value);
  if (year === null || year < EARLIEST_YEAR || year > LATEST_YEAR) return null;
  return year;
}

function yearMessage(field: string) {
  return `${field} must be a Year between ${EARLIEST_YEAR} and ${LATEST_YEAR}`;
}

// Whole numbers and Years as forms submit them: text in, a number out, or
// undefined when the text isn't one. Pure: no database, no UI.

// Bounds keep a timeline, and every Year on it, to a size the Chart can draw.
export const EARLIEST_YEAR = 1900;
export const LATEST_YEAR = 2200;

/** The most Years an Offset Moment can be from its input. */
export const MAX_OFFSET_YEARS = LATEST_YEAR - EARLIEST_YEAR;

/**
 * A whole number, possibly negative, or undefined. At most 15 digits, so it
 * is always exact.
 */
export function parseWholeNumber(value: unknown): number | undefined {
  if (typeof value !== "string") return undefined;
  const text = value.trim();
  return /^-?\d{1,15}$/.test(text) ? Number(text) : undefined;
}

/** A Year between EARLIEST_YEAR and LATEST_YEAR, or undefined. */
export function parseYear(value: unknown): number | undefined {
  const year = parseWholeNumber(value);
  if (year === undefined || year < EARLIEST_YEAR || year > LATEST_YEAR) {
    return undefined;
  }
  return year;
}

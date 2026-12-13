// What the Stream editor posts, turned into a Stream's stored fields, and the
// rules every Stream write must meet. Pure: no database, no UI.
import type { EndpointChoice } from "~/scenario/edits";
import { parseWholeNumber, parseYear } from "~/scenario/form-numbers";
import type { StreamInput } from "~/scenario/projection";
import type { PaletteColor } from "~/utils/palette";
import { isPaletteColor } from "~/utils/palette";

/** Everything the owner sets on a Stream. */
export interface StreamFields {
  name: string;
  /** A palette name, shared with Moments. */
  color: PaletteColor;
  direction: StreamInput["direction"];
  /** Never negative: direction says which way the money flows. */
  amountPerYear: number;
  /** A typed Year becomes a Moment created for the Stream when saved. */
  start: EndpointChoice;
  stop: EndpointChoice;
}

export interface StreamErrors {
  name?: string;
  color?: string;
  direction?: string;
  amount?: string;
  start?: string;
  stop?: string;
}

/**
 * The problems with a Stream's fields that make it unfit to store: a negative
 * amount, a Length on both ends, or a Length below 1. Whether a Moment belongs
 * to the Stream's Scenario is checked when writing.
 */
export function streamProblems(
  fields: Pick<StreamFields, "amountPerYear" | "start" | "stop">,
): StreamErrors {
  const errors: StreamErrors = {};
  if (!Number.isInteger(fields.amountPerYear) || fields.amountPerYear < 0) {
    errors.amount = "Amount can't be negative";
  }
  for (const which of ["start", "stop"] as const) {
    const end = fields[which];
    if (
      end.kind === "length" &&
      !(Number.isInteger(end.years) && end.years >= 1)
    ) {
      errors[which] = "Length must be at least 1 Year";
    }
  }
  if (fields.start.kind === "length" && fields.stop.kind === "length") {
    errors.stop = "Start and Stop can't both be a Length";
  }
  return errors;
}

/**
 * The Stream fields the editor posted, or what's wrong with them. An amount
 * entered per month is stored as 12 times that per Year.
 */
export function parseStreamForm(
  formData: FormData,
):
  | { fields: StreamFields; errors?: never }
  | { fields?: never; errors: StreamErrors } {
  const errors: StreamErrors = {};
  const name = text(formData, "name");
  if (name === "") errors.name = "Name is required";
  const color = text(formData, "color");
  if (!isPaletteColor(color)) errors.color = "Choose a color";
  const direction = text(formData, "direction");
  if (direction !== "income" && direction !== "expense") {
    errors.direction = "Choose Income or Expense";
  }

  const amountPerYear = parseAmountPerYear(formData);
  if (amountPerYear === undefined) {
    errors.amount = "Amount must be a whole number of dollars, 0 or more";
  }
  const start = parseStartOrStop(formData, "start");
  if (!start) errors.start = "Choose a Year, a Moment or a Length";
  const stop = parseStartOrStop(formData, "stop");
  if (!stop) errors.stop = "Choose a Year, a Moment or a Length";

  if (amountPerYear !== undefined && start && stop) {
    Object.assign(errors, streamProblems({ amountPerYear, start, stop }));
  }
  if (Object.keys(errors).length > 0) return { errors };
  return {
    fields: {
      name,
      color: color as PaletteColor,
      direction: direction as StreamFields["direction"],
      amountPerYear: amountPerYear as number,
      start: start as EndpointChoice,
      stop: stop as EndpointChoice,
    },
  };
}

/**
 * A Stream's start or stop as the editor currently shows it, or undefined
 * when it isn't complete yet. The editor posts a kind ("year" for a typed
 * Year, "moment" or "length") plus one input per kind; only the input for
 * the chosen kind counts. A typed Year or a Moment also comes with whether
 * the Anchor is "inclusive" (at, through) or "exclusive" (after, until);
 * without it, saving picks the default.
 */
export function parseStartOrStop(
  formData: FormData,
  which: "start" | "stop",
): EndpointChoice | undefined {
  const kind = text(formData, `${which}Kind`);
  const inclusive = parseInclusive(text(formData, `${which}Inclusive`));
  if (kind === "year") {
    const year = parseYear(text(formData, `${which}Year`));
    return year === undefined
      ? undefined
      : { kind: "typedYear", year, ...inclusive };
  }
  if (kind === "moment") {
    const momentId = text(formData, `${which}Moment`);
    return momentId === ""
      ? undefined
      : { kind: "moment", momentId, ...inclusive };
  }
  if (kind === "length") {
    const years = parseWholeNumber(text(formData, `${which}Length`));
    return years === undefined ? undefined : { kind: "length", years };
  }
  return undefined;
}

function parseInclusive(value: string): { inclusive?: boolean } {
  if (value === "inclusive") return { inclusive: true };
  if (value === "exclusive") return { inclusive: false };
  return {};
}

/**
 * The amount per Year the editor shows, or undefined when it isn't a whole
 * number. An amount entered per month is 12 times that per Year.
 */
export function parseAmountPerYear(formData: FormData): number | undefined {
  const amount = parseWholeNumber(text(formData, "amount"));
  if (amount === undefined) return undefined;
  return text(formData, "amountPer") === "month" ? amount * 12 : amount;
}

function text(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value.trim() : "";
}

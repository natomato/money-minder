// The Chart's shared columns: one per Year of the timeline, then a gutter for
// labels (Stream names, People's names). Every panel uses the same columns so
// they line up Year by Year.
import type { CSSProperties } from "react";

import type { YearSpan } from "~/scenario/projection";

const LABEL_GUTTER = "9rem";

export function chartColumns(years: number[]): CSSProperties {
  return {
    gridTemplateColumns: `repeat(${years.length}, minmax(0, 1fr)) ${LABEL_GUTTER}`,
  };
}

/** The grid column of a Year (CSS grid columns are 1-based). */
export function yearColumn(years: number[], year: number): number {
  return year - years[0] + 1;
}

/** The grid columns covering a span of Years. */
export function spanColumns(years: number[], span: YearSpan): CSSProperties {
  return {
    gridColumnStart: yearColumn(years, span.firstYear),
    gridColumnEnd: yearColumn(years, span.lastYear) + 1,
  };
}

/** The gutter column after the last Year. */
export const GUTTER_COLUMN: CSSProperties = { gridColumn: "-2 / -1" };

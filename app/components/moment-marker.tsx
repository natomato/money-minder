// A Moment's marker, wherever a Moment is drawn (the Moments panel, the Year
// axis, a Stream's end anchored to it): a filled dot in its color for a
// Moment with a fixed Year, an open circle in its color for a Calculated
// Moment.
import type { HTMLAttributes } from "react";

import type { ScenarioMoment } from "~/models/scenario.server";
import { PALETTE } from "~/utils/palette";

type MarkedMoment = Pick<ScenarioMoment, "name" | "color" | "calculation">;

/** Whether a Moment is a Calculated Moment: it has a calculation. */
export function isCalculated(moment: Pick<ScenarioMoment, "calculation">) {
  return moment.calculation !== null;
}

/**
 * The marker for a Moment. `className` sizes and places it; any other
 * attribute (a role, a label, data attributes) is passed on.
 */
export function MomentMarker({
  moment,
  className = "",
  ...attributes
}: { moment: MarkedMoment } & HTMLAttributes<HTMLSpanElement>) {
  const color = PALETTE[moment.color];
  const calculated = isCalculated(moment);
  const style = calculated
    ? `bg-white ${color.border}`
    : `border-white ${color.bg}`;
  return (
    <span
      data-calculated={calculated || undefined}
      {...attributes}
      className={`shrink-0 rounded-full border-2 ${style} ${className}`}
    />
  );
}

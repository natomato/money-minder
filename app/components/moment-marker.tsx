// A Moment's marker, wherever a Moment is drawn (the Moments panel, the Year
// axis, a Stream's end anchored to it): a filled dot in its color for a
// Simple Moment, an open circle in its color for a Calculated
// Moment.
import type { HTMLAttributes } from "react";

import type { ScenarioMoment } from "~/models/scenario.server";
import { momentKind } from "~/scenario/edits";
import { PALETTE } from "~/utils/palette";

type MarkedMoment = Pick<ScenarioMoment, "name" | "color" | "calculation">;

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
  const calculated = momentKind(moment) !== "simple";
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

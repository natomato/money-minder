// The Year axis of the Streams panel, with every Moment as a dot at its Year:
// filled for a Moment with a fixed Year, an open circle for a Calculated
// Moment.
import { chartColumns } from "~/chart/columns";
import type { PaletteColor } from "~/utils/palette";
import {
  PALETTE_BORDER_CLASSES,
  PALETTE_CLASSES,
  paletteColor,
} from "~/utils/palette";

export interface ChartMoment {
  id: string;
  name: string;
  color: string;
  /** Null for a Calculated Moment that can't be resolved; it isn't drawn. */
  year: number | null;
  isCalculated: boolean;
}

const MQ = {
  TINY_MAX: 380,
  PHONE_MAX: 500,
  PHABLET_MAX: 800,
  TABLET_MAX: 1030,
  MONITOR_LARGE: 2400,
};

// TODO: measure the viewport width in the browser (a clientLoader or
// useEffect); until then the Chart is laid out for a phone-sized screen.
const VIEWPORT_WIDTH = MQ.PHONE_MAX;

/** How many Years can be labelled at a viewport width. */
function labelsThatFit(vw: number): number {
  if (vw <= MQ.TINY_MAX) return 8;
  if (vw <= MQ.PHONE_MAX) return 12;
  if (vw <= MQ.TABLET_MAX) return 16;
  if (vw <= MQ.MONITOR_LARGE) return 24;
  return 30;
}

/**
 * Which Years get a label: every one if they all fit, otherwise every 2nd,
 * 3rd, 4th or (at most) 5th Year, starting from the first. The axis, the
 * ages and the Balance values all label the same Years.
 */
export function labelledYears(
  years: number[],
  vw = VIEWPORT_WIDTH,
): Set<number> {
  const space = labelsThatFit(vw);
  const every =
    [1, 2, 3, 4].find((n) => space >= Math.floor(years.length / n)) ?? 5;
  return new Set(years.filter((_, i) => i % every === 0));
}

export function YearAxis({
  years,
  moments,
  vw = VIEWPORT_WIDTH,
}: {
  years: number[];
  moments: ChartMoment[];
  vw?: number;
}) {
  // Compact Years, like '25, on small screens to fit more labels.
  const isCompact = vw <= MQ.PHABLET_MAX;
  const labelled = labelledYears(years, vw);
  return (
    <ol aria-label="Years" className="grid" style={chartColumns(years)}>
      {years.map((year) => (
        <li
          key={year}
          data-year={year}
          className="relative flex min-h-10 flex-col border-t-2 border-black"
        >
          <span className="absolute -top-2 left-0 flex w-full justify-center gap-0.5">
            {moments
              .filter((moment) => moment.year === year)
              .map((moment) => (
                <MomentDot key={moment.id} moment={moment} />
              ))}
          </span>
          {labelled.has(year) ? (
            <span className="mt-2 border-l-2 border-black pl-0.5 text-sm">
              {isCompact ? `'${year.toString().slice(-2)}` : year}
            </span>
          ) : null}
        </li>
      ))}
    </ol>
  );
}

function MomentDot({ moment }: { moment: ChartMoment }) {
  const color: PaletteColor = paletteColor(
    moment.color,
    `Moment ${moment.name}`,
  );
  return (
    <span
      role="img"
      aria-label={`${moment.name}, ${moment.year}`}
      title={`${moment.name}, ${moment.year}`}
      data-moment-id={moment.id}
      data-calculated={moment.isCalculated || undefined}
      className={`size-3.5 rounded-full border-2 ${
        moment.isCalculated
          ? `bg-white ${PALETTE_BORDER_CLASSES[color]}`
          : `border-white ${PALETTE_CLASSES[color]}`
      }`}
    />
  );
}

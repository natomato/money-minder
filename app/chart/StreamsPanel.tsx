// The Streams panel: Income Streams above the Year axis, each Person's ages
// beneath it, then Expense Streams, each a line across the Years it covers with its name at the right
// end. Positions and styles are derived here from the projection.
import { Link } from "react-router";

import type { ChartPerson } from "~/chart/AgeRows";
import { AgeRows } from "~/chart/AgeRows";
import { chartColumns, spanColumns } from "~/chart/columns";
import type { ChartMoment } from "~/chart/YearAxis";
import { YearAxis } from "~/chart/YearAxis";
import type { StreamProjection, YearSpan } from "~/scenario/projection";
import type { PaletteColor } from "~/utils/palette";
import {
  PALETTE_BORDER_CLASSES,
  PALETTE_CLASSES,
  PALETTE_TEXT_CLASSES,
  paletteColor,
} from "~/utils/palette";

/** How a Stream's start or stop is set, as stored. */
interface StartOrStop {
  kind: string;
  momentId: string | null;
}

export interface ChartStream {
  id: string;
  name: string;
  color: string;
  direction: "income" | "expense";
  start: StartOrStop;
  stop: StartOrStop;
}

export type ChartStreamProjection = Pick<
  StreamProjection,
  "firstYear" | "lastYear" | "isInvalid" | "spanInTimeline"
> & { stream: ChartStream };

export function StreamsPanel({
  years,
  streams,
  moments,
  people,
  ages,
}: {
  years: number[];
  streams: ChartStreamProjection[];
  moments: ChartMoment[];
  people: ChartPerson[];
  ages: { personId: string; ages: number[] }[];
}) {
  const income = streams.filter((s) => s.stream.direction === "income");
  const expense = streams.filter((s) => s.stream.direction === "expense");
  return (
    <section aria-label="Streams" className="w-full font-sans">
      <StreamList
        label="Income Streams"
        years={years}
        streams={income}
        moments={moments}
      />
      <YearAxis years={years} moments={moments} />
      <AgeRows years={years} people={people} ages={ages} />
      <StreamList
        label="Expense Streams"
        years={years}
        streams={expense}
        moments={moments}
      />
    </section>
  );
}

function StreamList({
  label,
  years,
  streams,
  moments,
}: {
  label: string;
  years: number[];
  streams: ChartStreamProjection[];
  moments: ChartMoment[];
}) {
  return (
    <ul aria-label={label} className="py-1">
      {streams.map((projection) => (
        <StreamRow
          key={projection.stream.id}
          years={years}
          projection={projection}
          moments={moments}
        />
      ))}
    </ul>
  );
}

function StreamRow({
  years,
  projection,
  moments,
}: {
  years: number[];
  projection: ChartStreamProjection;
  moments: ChartMoment[];
}) {
  const { stream, isInvalid, spanInTimeline } = projection;
  const color = paletteColor(stream.color, `Stream ${stream.name}`);
  const span = isInvalid
    ? invalidSpan(projection, years)
    : (spanInTimeline ?? undefined);

  return (
    <li
      className="grid min-h-8 items-center"
      style={chartColumns(years)}
      data-invalid={isInvalid || undefined}
    >
      {span ? (
        <div
          className="relative flex h-8 items-center"
          style={spanColumns(years, span)}
        >
          {!isInvalid && projection.firstYear === span.firstYear ? (
            <EndCap
              end={stream.start}
              streamColor={color}
              moments={moments}
              side="start"
            />
          ) : null}
          <div
            data-testid="stream-line"
            className={
              isInvalid
                ? `h-2 flex-1 border-2 border-dashed ${PALETTE_BORDER_CLASSES[color]}`
                : `h-2 flex-1 rounded ${PALETTE_CLASSES[color]}`
            }
          />
          {!isInvalid && projection.lastYear === span.lastYear ? (
            <EndCap
              end={stream.stop}
              streamColor={color}
              moments={moments}
              side="stop"
            />
          ) : null}
          <span className="absolute left-full ml-3 flex items-center gap-1 text-sm whitespace-nowrap">
            <Link
              to={`./streams/${stream.id}`}
              className={PALETTE_TEXT_CLASSES[color]}
            >
              {stream.name}
            </Link>
            {isInvalid ? <InvalidMark /> : null}
          </span>
        </div>
      ) : null}
    </li>
  );
}

/**
 * Where to draw an Invalid Stream so it stays visible: between its two
 * resolved Years (whichever order they're in) within the timeline, or across
 * the whole timeline when they can't be resolved.
 */
function invalidSpan(
  { firstYear, lastYear }: ChartStreamProjection,
  years: number[],
): YearSpan {
  const timeline = { firstYear: years[0], lastYear: years[years.length - 1] };
  if (firstYear === null || lastYear === null) return timeline;
  const from = Math.max(Math.min(firstYear, lastYear), timeline.firstYear);
  const to = Math.min(Math.max(firstYear, lastYear), timeline.lastYear);
  return from <= to ? { firstYear: from, lastYear: to } : timeline;
}

function InvalidMark() {
  return (
    <span
      className="rounded bg-red-100 px-1 text-xs font-semibold text-red-700"
      title="This Stream stops before it starts, so it adds nothing to the Balance"
    >
      Invalid
    </span>
  );
}

/**
 * A filled dot in the Moment's color for an end anchored to a Moment with a
 * fixed Year, an open circle in its color for one anchored to a Calculated
 * Moment, a
 * square block for an end anchored to a Year, nothing for an end set by a
 * Length.
 */
function EndCap({
  end,
  streamColor,
  moments,
  side,
}: {
  end: StartOrStop;
  streamColor: PaletteColor;
  moments: ChartMoment[];
  side: "start" | "stop";
}) {
  // Centered on the line's end, so even a one-Year Stream keeps its caps
  // inside its own row.
  const position =
    side === "start"
      ? "absolute left-0 -translate-x-1/2"
      : "absolute right-0 translate-x-1/2";
  if (end.kind === "year") {
    return (
      <span
        data-end-cap="year"
        data-side={side}
        className={`size-4 ${position} ${PALETTE_CLASSES[streamColor]}`}
      />
    );
  }
  if (end.kind === "moment") {
    const moment = moments.find((m) => m.id === end.momentId);
    if (!moment) return null;
    const color = paletteColor(moment.color, `Moment ${moment.name}`);
    if (moment.isCalculated) {
      return (
        <span
          data-end-cap="calculated-moment"
          data-side={side}
          title={moment.name}
          className={`size-4 rounded-full border-[3px] bg-white ${position} ${PALETTE_BORDER_CLASSES[color]}`}
        />
      );
    }
    return (
      <span
        data-end-cap="moment"
        data-side={side}
        title={moment.name}
        className={`size-4 rounded-full border-2 border-white ${position} ${PALETTE_CLASSES[color]}`}
      />
    );
  }
  return null;
}

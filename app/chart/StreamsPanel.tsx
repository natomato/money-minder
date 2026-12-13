// The Streams panel: Income Streams above the Year axis, each Person's ages
// beneath it, then Expense Streams, each a line across the Years it covers with its name at the right
// end. Positions and styles are derived here from the projection.
import { Link } from "react-router";

import type { ChartPerson } from "~/chart/AgeRows";
import { AgeRows } from "~/chart/AgeRows";
import { chartColumns, GUTTER_COLUMN, spanColumns } from "~/chart/columns";
import type { ChartMoment } from "~/chart/YearAxis";
import { YearAxis } from "~/chart/YearAxis";
import { isCalculated, MomentMarker } from "~/components/moment-marker";
import type { StreamProjection } from "~/scenario/projection";
import type { PaletteColor } from "~/utils/palette";
import { PALETTE, paletteColor } from "~/utils/palette";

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
  "firstYear" | "lastYear" | "spanInTimeline"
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
  const { stream, spanInTimeline: span } = projection;
  const color = paletteColor(stream.color, `Stream ${stream.name}`);
  const classes = PALETTE[color];
  const name = (
    <Link to={`./streams/${stream.id}`} className={classes.text}>
      {stream.name}
    </Link>
  );

  return (
    <li className="grid min-h-8 items-center" style={chartColumns(years)}>
      {span ? (
        <div
          className="relative flex h-8 items-center"
          style={spanColumns(years, span)}
        >
          {projection.firstYear === span.firstYear ? (
            <EndCap
              end={stream.start}
              streamColor={color}
              moments={moments}
              side="start"
            />
          ) : null}
          <div
            data-testid="stream-line"
            className={`h-2 flex-1 rounded ${classes.bg}`}
          />
          {projection.lastYear === span.lastYear ? (
            <EndCap
              end={stream.stop}
              streamColor={color}
              moments={moments}
              side="stop"
            />
          ) : null}
          <span className="absolute left-full ml-3 text-sm whitespace-nowrap">
            {name}
          </span>
        </div>
      ) : (
        // An Empty Stream, or one outside the timeline: nothing to draw, but
        // its name stays in the gutter so it can still be edited.
        <span className="ml-3 text-sm whitespace-nowrap" style={GUTTER_COLUMN}>
          {name}
        </span>
      )}
    </li>
  );
}

/**
 * The Moment's marker (see `MomentMarker`) for an end anchored to a Moment,
 * a square block for an end anchored to a Year, nothing for an end set by a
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
        className={`size-4 ${position} ${PALETTE[streamColor].bg}`}
      />
    );
  }
  if (end.kind === "moment") {
    const moment = moments.find((m) => m.id === end.momentId);
    if (!moment) return null;
    return (
      <MomentMarker
        moment={moment}
        data-end-cap={isCalculated(moment) ? "calculated-moment" : "moment"}
        data-side={side}
        title={moment.name}
        className={`size-4 ${position}`}
      />
    );
  }
  return null;
}

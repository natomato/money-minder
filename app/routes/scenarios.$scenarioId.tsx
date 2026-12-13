import React, { PropsWithChildren } from "react";
import type { LoaderFunctionArgs } from "react-router";
import {
  data,
  Link,
  NavLink,
  Outlet,
  useLoaderData,
  isRouteErrorResponse,
  useRouteError,
} from "react-router";
import invariant from "tiny-invariant";

import { MomentsPanel } from "~/components/moments-panel";
import { Sharing } from "~/components/sharing";
import { loadScenario, orNotFound } from "~/models/scenario.server";
import { getUserId } from "~/session.server";
import { shorten } from "~/utils";
import type { PaletteColor } from "~/utils/palette";
import { PALETTE_CLASSES, paletteColor } from "~/utils/palette";

export const loader = async ({ request, params }: LoaderFunctionArgs) => {
  invariant(params.scenarioId, "scenarioId not found");
  const { value: scenario, canEdit } = orNotFound(
    await loadScenario(params.scenarioId, await getUserId(request)),
  );
  return data({ scenario, canEdit });
};

const MQ = {
  TINY_MAX: 380,
  PHONE_MIN: 381,
  PHONE_MAX: 500,
  PHABLET_MIN: 501,
  PHABLET_MAX: 800,
  TABLET_MIN: 801,
  TABLET_MAX: 1030,
  MONITOR_MIN: 1031,
  MONITOR_LARGE: 2400,
};
// Adjust the number of tick marks displayed based on viewport width
function XAxis({ units, vw }: { units: number[]; vw: number }) {
  let tickMarks: number;
  //use compact years, like `25, on small screens to fit more tickMarks
  const isCompact = vw <= MQ.PHABLET_MAX;
  let values = units.map((unit) => {
    if (isCompact) {
      return `'${unit.toString().slice(-2)}`;
    }
    return unit.toString();
  });

  if (vw <= MQ.TINY_MAX) {
    tickMarks = 8;
  } else if (vw <= MQ.PHONE_MAX) {
    tickMarks = 12;
  } else if (vw <= MQ.PHABLET_MAX) {
    tickMarks = 16;
  } else if (vw <= MQ.TABLET_MAX) {
    tickMarks = 16;
  } else if (vw <= MQ.MONITOR_LARGE) {
    tickMarks = 24;
  } else {
    tickMarks = 30;
  }

  values = pickEveryFew(values, tickMarks); //from ['1', '2', '3', '4'] => ['1', '', '3', '']

  const columns = {
    gridTemplateColumns: `repeat(${units.length}, minmax(0, 1fr))`,
  };
  return (
    <div className="grid" style={columns}>
      {values.map((value, index) => {
        if (value) {
          return (
            <div className="border-l-2 border-black text-sm" key={index}>
              {value}
            </div>
          );
        } else {
          return <div key={index}></div>;
        }
      })}
    </div>
  );
}

// Find the best fit for xaxis
// if given [1..10] and you have 10 slots = [1,2,3,4,5,6,7,8,9]
// if given [1..10] and you have 9 slots = same as 5
// if given [1..10] and you have 6 slots = same as 5
// if given [1..10] and you have 5 slots = ['1','', '3', '', '5'...'9']
// if given [1..10] and you have 4 slots = ['1', '', '', '4', ... '10']
function pickEveryFew(list: string[], spaceAvailable: number): string[] {
  const full = list.length;
  const half = Math.floor(full / 2);
  const third = Math.floor(full / 3);
  const fourth = Math.floor(full / 4);
  const fifth = Math.floor(full / 5);
  let addEvery;
  if (spaceAvailable >= full) {
    addEvery = 1;
  } else if (spaceAvailable >= half) {
    addEvery = 2;
  } else if (spaceAvailable >= third) {
    addEvery = 3;
  } else if (spaceAvailable >= fourth) {
    addEvery = 4;
  } else if (spaceAvailable >= fifth) {
    addEvery = 5;
  } else {
    addEvery = 5;
    console.log(
      "Reached the limit of the x-axis compactness. Cannot show less than 1 every 5",
    );
  }

  return list.map((v, idx) => {
    if (idx % addEvery === 0) {
      return v.toString();
    }
    return "";
  });
}

interface BarProps {
  row: number;
  gridStart: number;
  gridStop: number;
  color: PaletteColor;
  name: string;
  id: string;
}
function Bar({ gridStart, gridStop, row, color, name, id }: BarProps) {
  const position = {
    gridColumnStart: gridStart || "none",
    gridColumnEnd: gridStop || "none",
    gridRow: row,
  };
  const label = {
    gridColumnStart: -4,
    gridColumnEnd: -1,
    gridRow: row,
  };
  const barColor = color ? PALETTE_CLASSES[color] : "";
  const classNames = `place-items-center text-sm min-h-8 flex rounded ${barColor}`;
  return (
    <>
      <div
        className="z-10 flex min-h-8 place-items-center text-sm"
        style={label}
        id={shorten(name)}
      >
        <Link
          to={`./streams/${id}`}
          className="overflow-hidden whitespace-nowrap"
        >
          {name}
        </Link>
      </div>
      <div className={classNames} style={position} id={shorten(id)}></div>
    </>
  );
}

interface GridProps {
  cols: number;
  rows: number;
}

const Grid: React.FC<PropsWithChildren<GridProps>> = ({
  rows,
  cols,
  children,
}) => {
  const columns = {
    gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`,
    gridTemplateRows: `repeat(${rows}, 2rem)`,
  };

  return (
    <div className="grid" style={columns}>
      {children}
    </div>
  );
};

/** One labelled row per Person beneath the Year axis: their age in each Year. */
function Ages({
  people,
  ages,
}: {
  people: { id: string; name: string }[];
  ages: { personId: string; ages: number[] }[];
}) {
  return people.map((person) => {
    const personAges =
      ages.find(({ personId }) => personId === person.id)?.ages ?? [];
    const columns = {
      gridTemplateColumns: `repeat(${personAges.length}, minmax(0, 1fr))`,
    };
    return (
      <div
        key={person.id}
        role="group"
        aria-label={`Ages of ${person.name}`}
        className="text-xs"
      >
        <div className="text-slate-600">{person.name}</div>
        <div className="grid" style={columns}>
          {personAges.map((age, index) => (
            <div key={index} className="text-center">
              {age}
            </div>
          ))}
        </div>
      </div>
    );
  });
}

type NoRowBarProps = Omit<BarProps, "row">;
export default function ChartPage() {
  const { scenario, canEdit } = useLoaderData<typeof loader>();

  const gridCols = scenario.years.length;
  const firstYear = scenario.years[0];
  //TODO: get the vw in a clientLoader or useEffect, because browser only
  const vw = MQ.PHONE_MAX;

  const bars = scenario.streams.map(({ stream, spanInTimeline }) => {
    const { id, name, color } = stream.record;
    // CSS grid columns are 1-based with an exclusive end; 0 hides the bar.
    const gridStart = spanInTimeline
      ? spanInTimeline.firstYear - firstYear + 1
      : 0;
    const gridStop = spanInTimeline
      ? spanInTimeline.lastYear - firstYear + 2
      : 0;

    return {
      isIncome: stream.direction === "income",
      props: {
        gridStart,
        gridStop,
        name,
        color: paletteColor(color, `Stream ${name}`),
        id,
      },
    };
  });
  interface AccumulatorType {
    incomes: NoRowBarProps[];
    expenses: NoRowBarProps[];
  }
  const { incomes, expenses } = bars.reduce<AccumulatorType>(
    (acc, bar) => {
      if (bar.isIncome) {
        acc.incomes.push(bar.props);
      } else {
        acc.expenses.push(bar.props);
      }
      return acc;
    },
    { incomes: [], expenses: [] },
  );

  return (
    <main className="m-4 flex flex-col">
      <div className="mb-4 flex items-baseline gap-4">
        <h1 className="text-2xl">
          <NavLink to=".">{scenario.name}</NavLink>
        </h1>
        {canEdit ? (
          <Link to="household" className="text-blue-700 underline">
            Edit Household
          </Link>
        ) : null}
      </div>
      {canEdit ? (
        <Sharing scenarioId={scenario.id} shared={scenario.shared} />
      ) : null}
      <MomentsPanel
        scenarioId={scenario.id}
        moments={scenario.moments}
        canEdit={canEdit}
      />
      <section className="min-h-80 w-full font-sans text-2xl">
        <Grid rows={incomes.length} cols={gridCols}>
          {incomes.map((income, index) => (
            <Bar {...income} row={index + 1} key={shorten(income.id)} />
          ))}
        </Grid>
        <XAxis units={scenario.years} vw={vw} />
        <Ages people={scenario.people} ages={scenario.ages} />
        <Grid rows={expenses.length} cols={gridCols}>
          {expenses.map((expense, index) => (
            <Bar {...expense} row={index + 1} key={shorten(expense.id)} />
          ))}
        </Grid>
      </section>
      <Outlet />
    </main>
  );
}

export function ErrorBoundary() {
  const error = useRouteError();

  if (error instanceof Error) {
    return <div>An unexpected error occurred: {error.message}</div>;
  }

  if (!isRouteErrorResponse(error)) {
    return <h1>Unknown Error</h1>;
  }

  if (error.status === 404) {
    return <div>Scenario not found</div>;
  }

  return <div>An unexpected error occurred: {error.statusText}</div>;
}
